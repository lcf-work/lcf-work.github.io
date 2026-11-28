# 小蜘蛛侠的声音

主页气泡里的语音是用 Spark-TTS 的「声音设计」模式生成的原创声音：只给定男声、高音调、快语速，没有参考任何人的录音，不模仿任何配音演员。选中的是 8 个候选里的 0 号（2026-11-28 用户试听后选定；`voices/v00.npy` 是它的 32 个音色 token，`voices/report.json` 是 8 个候选的音高和回听结果）。`Thwip!` 不是人声，是 `post.py` 合成的蛛丝音效。

依赖 `/media/robot/PHILIPS/voice` 里的 Spark-TTS 代码、权重和 conda 环境 `voice`。这台机器要绑 E 核运行：

```bash
cd tools/spidey-voice
PY="taskset -c 16-31 /home/robot/miniconda3/envs/voice/bin/python -s"
$PY spidey_voice.py design      # 重新生成 8 个候选声音到 voices/（试听 voices/v*.mp3）
$PY spidey_voice.py lines 0     # 用 0 号声音念 LINES 里的每一句，每句 6 个候选，按 Whisper 回听挑
$PY post.py                     # 切静音、统一响度、转 mp3 到 ../../assets/spidey/
```

加新台词：改 `spidey_voice.py` 的 `LINES`，跑 `lines` 和 `post.py`，再在 `index.html` 的 `LINES`/`POKED` 和 `VOICE` 映射里加上。
Spark-TTS 权重许可为 CC BY-NC-SA 4.0，页面页脚已注明。
