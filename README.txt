COIN CANYON - YouTube Playables bundle
======================================
Upload: YouTube Studio > Content > Playables (or the Playables developer page), upload this folder/zip with index.html at the root.
Files:  index.html style.css engine.js levels.js render.js game.js press-start-2p.ttf FONT-LICENSE.txt
The SDK script (https://www.youtube.com/game_api/v1) is the first script in index.html. All other paths are relative.

SDK usage:  firstFrameReady() after first paint, loadData() then gameReady(), saveData() after every level clear / setting change,
            sendScore() with the best total (sum of the best score of every level) - the saved "best" always equals the last sent value,
            system.onPause/onResume (freezes simulation, input and audio), isAudioEnabled/onAudioEnabledChange, health.logError.
Outside YouTube the game falls back to localStorage so you can test it from any web server.

Levels: 100 levels, 10 worlds x 10 levels, generated from fixed seeds (identical every run). Difficulty rises level by level:
        hazard density, enemy speed and level length grow; one new idea per world (bats w2, saws w3, floating islands w4...).
Scoring: 10/coin, 100/stomp, clear bonus 500 + 200 per life left. Stars: clear, 70% of coins, finish with all 3 lives.
Controls: Arrows/A,D move - Space/W/Up jump - Esc or P menu. On-screen pad for touch and mouse.
