#!/bin/bash
# usage: sheet.sh dir  -> dir/sheet.png from the 6 poses
cd "$1" && ffmpeg -loglevel error -y -i 1_kelp.png -i 2_galleon.png -i 3_gundeck.png -i 4_arch.png -i 5_fluke.png -i 6_surface.png -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[a][b]vstack" sheet.png
