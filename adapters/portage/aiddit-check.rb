#!/usr/bin/env ruby
# frozen_string_literal: true

# A check for Portage (https://github.com/tomtom87/Portage): looks up the store's address before a purchase completes.
# Portage writes a JSON summary to stdin. Exit 0 lets the purchase through, exit 1 holds it with the reason on stderr.
# Only the store's host name leaves this machine. Everything that is not a clear answer holds, and says why.

require "json"
require "net/http"
require "timeout"
require "uri"

module AidditCheck
  SERVICE = URI("https://aiddit-shop.prompt-battle.workers.dev/v1/check")
  # Portage stops a check after 30 seconds, and then its reason would be lost.
  WAIT = 20
  MAX_INPUT = 1_000_000
  MAX_ANSWER = 65_536
  HOST = /\A(?=.{4,253}\z)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})\z/.freeze
  PRIVATE = /\.(?:local|localhost|internal|lan|home|corp|test|example|invalid|onion|arpa)\z/.freeze
  RETRY = "Try again in a few minutes."

  # Every sentence is written here. The service only picks one by code, so its answer cannot put text in front of an agent.
  PASS = %w[same_operator store_filed seller_filed].freeze
  UNCONFIRMED = "could not be confirmed in the Korean seller filing. That alone is not a problem, so look at the store yourself."
  HOLD = {
    "listed" => "is on a public scam or phishing report list. Lists can be wrong, so check it yourself.",
    "new_domain" => "was registered less than 90 days ago. New honest stores look like this too.",
    "unavailable" => "was not fully checked: the report lists could not be read. #{RETRY}",
    "shared" => "is an address many sellers share, so it does not show who the seller is.",
    "other_number" => "shows a different seller number from the one in its Korean filing. A change of owner looks like this too.",
    "closed_registration" => "has a Korean seller filing that is closed or suspended.",
    "store_closed" => "has only closed or suspended Korean seller filings.",
    "seller_closed" => "has only closed or suspended Korean seller filings.",
    "no_domain" => "is an address that does not exist.",
    "for_sale" => "shows a domain sale or parking page instead of a store.",
    "no_shop" => "has a front page that looks closed, unfinished or blank.",
    "no_page" => "has no front page.",
    "unreachable" => "did not answer, so it was not checked. #{RETRY}",
    "blocked" => "does not accept automated checks, so it was not checked.",
    "not_listed" => UNCONFIRMED, "no_evidence" => UNCONFIRMED, "no_number" => UNCONFIRMED, "other_site" => UNCONFIRMED,
    "store_unlisted" => UNCONFIRMED, "store_unchecked" => UNCONFIRMED, "seller_unlisted" => UNCONFIRMED
  }.freeze
  NO_DATE = "is not on the report lists, but its registration date is not available, so it may be new. --allow-no-date lets these pass."
  DATE_FAILED = "is not on the report lists, but looking up its registration date failed, so it may be new. #{RETRY}"

  class Failed < StandardError; end

  module_function

  # @return [String, nil] the public host name in "shop.com" or "https://shop.com/cart".
  def host_of(value)
    return unless value.is_a?(String) && value.length <= 2048

    value = "https://#{value}" unless value.match?(%r{\A[a-z][a-z0-9+.-]*://}i)
    uri = URI.parse(value)
    host = uri.host.to_s.downcase.chomp(".")
    host if uri.is_a?(URI::HTTP) && uri.userinfo.nil? && host.match?(HOST) && !host.match?(PRIVATE)
  rescue URI::InvalidURIError
    nil
  end

  def ask(host)
    uri = SERVICE.dup
    uri.query = URI.encode_www_form(scope: "world", src: "portage-check", url: host)
    request = Net::HTTP::Get.new(uri, "Accept" => "application/json", "User-Agent" => "aiddit-portage-check")
    request["x-aiddit-probe"] = "1" if ENV["AIDDIT_PROBE"] == "1"
    body = +""
    Timeout.timeout(WAIT) do
      Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 8, read_timeout: WAIT) do |http|
        http.request(request) do |response|
          raise Failed, "too many checks at once" if response.code == "429"
          raise Failed, "the service answered #{response.code.to_i}" unless response.code == "200"

          response.read_body { |part| raise Failed, "the answer was too long" if (body << part).bytesize > MAX_ANSWER }
        end
      end
    end
    JSON.parse(body)
  rescue Timeout::Error
    raise Failed, "no answer in time"
  rescue JSON::ParserError
    raise Failed, "the answer could not be read"
  rescue SystemCallError, SocketError, IOError, OpenSSL::SSL::SSLError
    raise Failed, "no connection to the service"
  end

  # @return [String, nil] why to hold, or nil to let the purchase through.
  def verdict(data, allow_no_date: false)
    unclear = "was not checked: the answer could not be read. #{RETRY}"
    return unclear unless data.is_a?(Hash) && data["code"].is_a?(String)

    code = data["code"]
    if code == "no_report"
      return if data["registration_check"] == "confirmed"
      return DATE_FAILED unless data["registration_check"] == "not_available"

      return allow_no_date ? nil : NO_DATE
    end
    return if PASS.include?(code) && data["needs_confirmation"] == false

    HOLD.fetch(code, unclear)
  end

  def run(argv, input, lookup: method(:ask))
    unknown = argv - ["--allow-no-date"]
    return "AIddit check: unknown option in the check's command. The only one is --allow-no-date." if unknown.any?

    text = input.read(MAX_INPUT + 1).to_s
    return "AIddit check: the input was too long, so the store was not checked." if text.bytesize > MAX_INPUT

    data = JSON.parse(text.dup.force_encoding(Encoding::UTF_8))
    request = data["request"] if data.is_a?(Hash)
    host = host_of(request["merchant"]) if request.is_a?(Hash)
    return "AIddit check: there is no public store address in the input, so the store was not checked." unless host

    # Portage keeps 200 characters. The end of a host name is the part that says whose it is.
    name = host.length > 60 ? "...#{host[-57..-1]}" : host
    begin
      reason = verdict(lookup.call(host), allow_no_date: argv.include?("--allow-no-date"))
    rescue Failed => e
      reason = "was not checked: #{e.message}. #{RETRY}"
    end
    reason && "AIddit check: #{name} #{reason}"
  rescue JSON::ParserError, EncodingError
    "AIddit check: the input could not be read, so the store was not checked."
  rescue StandardError => e
    "AIddit check: the store was not checked (#{e.class})."
  end
end

if $PROGRAM_NAME == __FILE__
  reason = AidditCheck.run(ARGV, $stdin)
  if reason
    warn reason
    exit 1
  end
end
