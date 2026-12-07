#!/bin/bash
set -euo pipefail

images="$SRCROOT/../../public/images"
output="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/Artwork"
mkdir -p "$output"
# The web host's menu music, bundled at the app root.
cp "$SRCROOT/../../public/audio/menu.mp3" "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/menu.mp3"
for folder in suspects items locations times ui; do
    for source in "$images/$folder"/*.png; do
        name=${source##*/}
        limit=650
        if [[ "$folder" == "ui" ]]; then limit=1500; fi
        /usr/bin/sips -s format jpeg -s formatOptions 85 -Z "$limit" "$source" --out "$output/${name%.png}.jpg" >/dev/null
    done
done
# Item 199: the culprit's arrest, one per suspect.
for arrest in "$images/arrests"/S*-1600.webp; do
    [[ -f "$arrest" ]] || continue
    base=${arrest##*/}
    cp "$arrest" "$output/arrest-${base%-1600.webp}.webp"
done
# Item 176: the secret passage walk-in.
[[ -f "$images/passage/secret-passage-1600.webp" ]] && cp "$images/passage/secret-passage-1600.webp" "$output/passage-walk.webp"
# Item 172: Search the Room scenes.
for scene in "$images/search"/*-1600.webp; do
    [[ -f "$scene" ]] || continue
    base=${scene##*/}
    cp "$scene" "$output/search-${base%-1600.webp}.webp"
done
/usr/bin/sips -s format jpeg -s formatOptions 85 -Z 800 "$images/Back of card design.png" \
    --out "$output/Back of card design.jpg" >/dev/null
# Card Asset Bank (FEEDBACK #38 / docs/digital/CARD_BANK.md):
# Bundle 480 px WebP faces for strips/grids, 1400 px WebP faces for big reveals/gallery,
# 640 px transparent suspect medallions for lobby/sidebar, and 384 px transparent board pawns.
if [[ -d "$images/cards" ]]; then
    for face in "$images/cards"/S*-face-720.jpg; do
        [[ -f "$face" ]] || continue
        base=${face##*/}
        cp "$face" "$output/${base%-720.jpg}.jpg"
    done
    for large in "$images/cards"/*-1400.webp; do
        [[ -f "$large" ]] || continue
        cp "$large" "$output/${large##*/}"
    done
fi
if [[ -d "$images/cards/bank" ]]; then
    for mid in "$images/cards/bank"/*-480.webp; do
        [[ -f "$mid" ]] || continue
        cp "$mid" "$output/${mid##*/}"
    done
    for med in "$images/cards/bank"/S*-medallion-640.webp; do
        [[ -f "$med" ]] || continue
        base=${med##*/}
        cp "$med" "$output/${base%-640.webp}.webp"
    done
    for pawn in "$images/cards/bank"/S*-pawn-384.webp; do
        [[ -f "$pawn" ]] || continue
        base=${pawn##*/}
        cp "$pawn" "$output/${base%-384.webp}.webp"
    done
fi
# Item 151: the solved-case envelope layers.
if [[ -d "$images/envelope" ]]; then
    for layer in "$images/envelope"/*.webp; do
        [[ -f "$layer" ]] || continue
        cp "$layer" "$output/${layer##*/}"
    done
fi
if [[ -f "$images/board/board.jpg" ]]; then
    /usr/bin/sips -s format jpeg -s formatOptions 88 -Z 2200 "$images/board/board.jpg" \
        --out "$output/board.jpg" >/dev/null
elif [[ -f "$images/board/board.png" ]]; then
    /usr/bin/sips -s format jpeg -s formatOptions 88 -Z 2200 "$images/board/board.png" \
        --out "$output/board.jpg" >/dev/null
else
    rm -f "$output/board.jpg"
fi

# Prefer the approved landscape masters. The web's landscape derivatives support
# builds made without the design directory.
theme_dir="$SRCROOT/../../docs/digital/theme"
for name in hero-01-suspects-mansion hero-02-art-deco-title-backdrop \
    hero-03-evidence-room hero-04-tudor-mansion-twilight hero-05-box-medallion-montage; do
    if [[ -f "$theme_dir/stills/$name.png" ]]; then
        /usr/bin/sips -s format jpeg -s formatOptions 90 -Z 1920 "$theme_dir/stills/$name.png" \
            --out "$output/$name.jpg" >/dev/null
    elif [[ -f "$images/theme/$name-1376.webp" ]]; then
        /usr/bin/sips -s format jpeg -s formatOptions 90 "$images/theme/$name-1376.webp" \
            --out "$output/$name.jpg" >/dev/null
    fi
done

brand_icon="$theme_dir/../icons/option1-royal-card-lens.png"
if [[ -f "$brand_icon" ]]; then
    /usr/bin/sips -s format jpeg -s formatOptions 90 -Z 256 "$brand_icon" \
        --out "$output/brand-icon.jpg" >/dev/null
elif [[ -f "$images/theme/app-icon-160.webp" ]]; then
    cp "$images/theme/app-icon-160.webp" "$output/brand-icon.webp"
fi
