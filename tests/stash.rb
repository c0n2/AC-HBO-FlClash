# YAML and linkage check. No network calls.
require 'yaml'
src = File.read(File.join(__dir__, '..', 'Stash', 'AC-NF-Diagnostic-R4.stoverride'))
config = YAML.safe_load(src)
abort unless config.keys.sort == %w[desc http name script-providers]
http = config.fetch('http')
abort unless http.keys.sort == %w[mitm script] && http['mitm'] == ['*.oca.nflxvideo.net']
abort unless http['script'].size == 1
rule = http['script'].first
abort unless rule.fetch('type') == 'response' && rule.fetch('require-body') == true
abort unless rule.fetch('timeout') == 15 && rule.fetch('max-size') == 1572864
providers = config.fetch('script-providers')
abort unless providers.keys == [rule.fetch('name')]
provider = providers.fetch('AC-N4b-Netflix-Official')
abort unless provider.keys.sort == %w[interval url] && provider.fetch('interval') == 86400
abort unless provider.fetch('url').end_with?('AC-NF-iOS-R4.js')
puts 'PASS Stash YAML and script binding'
