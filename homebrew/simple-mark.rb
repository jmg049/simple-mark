cask "simple-mark" do
  version "0.3.0"

  on_arm do
    sha256 "REPLACE_WITH_ARM64_SHA256"
    url "https://github.com/jmg049/simple-mark/releases/download/v#{version}/simple-mark_#{version}_aarch64.dmg"
  end

  on_intel do
    sha256 "REPLACE_WITH_X64_SHA256"
    url "https://github.com/jmg049/simple-mark/releases/download/v#{version}/simple-mark_#{version}_x64.dmg"
  end

  name "simple-mark"
  desc "Focused markdown reader and editor"
  homepage "https://github.com/jmg049/simple-mark"

  app "simple-mark.app"

  zap trash: [
    "~/Library/Application Support/jmg-software.simple-mark.dev",
    "~/Library/Preferences/jmg-software.simple-mark.dev.plist",
    "~/Library/Saved Application State/jmg-software.simple-mark.dev.savedState",
  ]
end
