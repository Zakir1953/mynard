'use strict';
// Звук броска зар — те же 10 записей, что на Android (BigSoundBank № 0581, CC0).
// hitsMs — моменты ударов от начала файла: анимация кубиков строится по ним.
const DiceSound = ((base) => {
  const clips = [
    [675, [20, 70, 135, 175]], [1095, [20, 105, 210]], [1100, [20, 75, 120]], [790, [20, 90, 155, 230, 270, 310]],
    [610, [20, 80, 160, 195, 235]], [820, [20, 90, 135, 225, 260, 315]], [640, [20, 90, 165, 205, 240]],
    [890, [20, 90, 195, 260]], [630, [20, 90, 160, 230, 265, 380]], [690, [20, 140, 220, 255, 330, 405]],
  ].map(([lengthMs, hitsMs], i) => ({ file: new URL(`sounds/dice_roll_${i + 1}.wav`, base).href, lengthMs, hitsMs, buffer: null }));

  let ctx = null;
  let lastIndex = -1;
  let current = null;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    for (const c of clips) {
      fetch(c.file).then((r) => r.arrayBuffer())
        .then((b) => new Promise((ok, fail) => ctx.decodeAudioData(b, ok, fail)))
        .then((buf) => { c.buffer = buf; }).catch(() => {});
    }
  }

  /** iPhone разрешает звук только после касания: вызывается из обработчика касаний. */
  function unlock() {
    init();
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function pick() {
    let i = Math.floor(Math.random() * clips.length);
    if (i === lastIndex) i = (i + 1) % clips.length;
    lastIndex = i;
    return clips[i];
  }

  /** Проиграть запись так, чтобы её первый удар прозвучал через firstContactMs от текущего момента. */
  function play(clip, firstContactMs) {
    stop(0);
    if (!ctx || !clip.buffer || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = clip.buffer;
    src.connect(gain).connect(ctx.destination);
    const delay = Math.max(0, firstContactMs - clip.hitsMs[0]) / 1000;
    src.start(ctx.currentTime + delay);
    current = { src, gain };
  }

  /** Кубики остановились — звук быстро затихает (за fadeMs) и обрывается. */
  function stop(fadeMs = 90) {
    if (!current || !ctx) return;
    const { src, gain } = current;
    current = null;
    const t = ctx.currentTime;
    try {
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
      src.stop(t + fadeMs / 1000 + 0.01);
    } catch (e) { /* уже остановлен */ }
  }

  return { pick, play, stop, unlock };
})(document.currentScript.src);
