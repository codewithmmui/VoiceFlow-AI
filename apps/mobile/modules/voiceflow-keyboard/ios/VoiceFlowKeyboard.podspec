Pod::Spec.new do |s|
  s.name = 'VoiceFlowKeyboard'
  s.version = '0.1.0'
  s.summary = 'Explicit one-way transfer of reviewed VoiceFlow text.'
  s.description = 'Writes a short-lived, protected prepared transcript to the VoiceFlow app group.'
  s.license = { :type => 'Proprietary' }
  s.author = 'VoiceFlow AI'
  s.homepage = 'https://example.invalid'
  s.platform = :ios, '15.1'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
