#!/bin/zsh
# Export the four cards (1080x1920) and one comparison sheet per test couplet.
cd "${0:A:h}"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() {
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --virtual-time-budget=5000 --window-size=$3 --screenshot="$PWD/out/$1.png" "file://$PWD/index.html$2" 2>/dev/null
}
for card in mahtab poster kashi noghte; do
  shot $card "?card=$card" 1080,1920
  shot bg-$card "?card=$card&bg=1" 1080,1920   # art only, no text
done
shot sheet "" 1800,720
for c in short long erab; do shot sheet-$c "?c=$c" 1800,720; done
ls out
