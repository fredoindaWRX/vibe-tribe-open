// A small, nonmodal mixer beside the walk bar. The audio engine owns persistence.
export function bindAudioControls(ambience, { onOpen } = {}) {
  const $ = id => document.getElementById(id);
  const sound = $('wSound'), settings = $('wSoundSettings'), panel = $('wAudioPanel');
  const music = $('wMusic'), volume = $('wVolume'), value = $('wVolumeValue');
  const status = $('wAudioStatus'), dismiss = $('wAudioClose');
  const channels = [['ambience', 'wAmbienceVolume'], ['music', 'wMusicVolume'], ['effects', 'wEffectsVolume']]
    .map(([kind, id]) => ({ kind, input: $(id), output: $(id + 'Value') }));
  if (![sound, settings, panel, music, volume, value, status, dismiss, ...channels.flatMap(c => [c.input, c.output])].every(Boolean)) {
    return { sync() {}, close() {}, dispose() {} };
  }

  const supported = typeof window.AudioContext === 'function' || typeof window.webkitAudioContext === 'function';
  const listeners = [];
  let disposed = false;
  const listen = (target, type, fn) => {
    target.addEventListener(type, fn);
    listeners.push(() => target.removeEventListener(type, fn));
  };
  const contains = target => target instanceof Node && (panel.contains(target) || settings.contains(target) || sound.contains(target));

  function sync() {
    if (disposed) return;
    const enabled = !!ambience.on;
    const percent = Math.round(Math.max(0, Math.min(1, Number(ambience.volume) || 0)) * 100);
    sound.dataset.on = String(enabled);
    sound.textContent = enabled ? '🔊' : '🔇';
    sound.setAttribute('aria-pressed', String(enabled));
    sound.title = enabled ? 'Mute station sound' : 'Turn on station sound';
    music.checked = !!ambience.musicOn;
    volume.value = String(percent);
    volume.setAttribute('aria-valuetext', `${percent} percent`);
    value.value = `${percent}%`;
    value.textContent = `${percent}%`;
    for (const channel of channels) {
      const level = Math.round(Math.max(0, Math.min(100, Number(ambience.level(channel.kind)) || 0)));
      channel.input.value = String(level);
      channel.input.setAttribute('aria-valuetext', `${level} percent`);
      channel.output.value = `${level}%`;
      channel.output.textContent = `${level}%`;
      channel.input.disabled = !supported;
    }
    sound.disabled = music.disabled = volume.disabled = !supported;
    const message = !supported ? 'Sound is not available in this browser.'
      : !enabled ? 'All sound is muted. Use the speaker button to turn it on.'
      : percent === 0 ? 'Volume is at zero. Raise it to hear the station.'
      : ambience.musicOn ? 'Light music, ambience and interaction sounds.'
      : 'Ambience and interaction sounds. Music is off.';
    if (status.textContent !== message) status.textContent = message;
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return;
    if (!restoreFocus && panel.contains(document.activeElement)) document.activeElement.blur();
    panel.hidden = true;
    settings.setAttribute('aria-expanded', 'false');
    if (restoreFocus && settings.isConnected) settings.focus({ preventScroll: true });
  }

  function open() {
    onOpen?.();
    sync();
    panel.hidden = false;
    settings.setAttribute('aria-expanded', 'true');
    panel.focus({ preventScroll: true });
  }

  // Keep button activation keys out of the walking shortcuts. Keyup still reaches
  // the walk controller so a movement key released over this UI cannot stick.
  const buttonKey = event => {
    if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault(); event.stopPropagation(); close(true);
    }
  };
  listen(sound, 'keydown', buttonKey);
  listen(settings, 'keydown', buttonKey);
  listen(panel, 'keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
  });
  listen(sound, 'click', () => {
    const enabled = ambience.toggle();
    if (enabled) ambience.start();
    sync();
  });
  listen(settings, 'click', () => panel.hidden ? open() : close(true));
  listen(dismiss, 'click', () => close(true));
  listen(music, 'change', () => {
    if (music.checked !== !!ambience.musicOn) ambience.toggleMusic();
    if (ambience.musicOn && ambience.on) ambience.start();
    sync();
  });
  listen(volume, 'input', () => {
    ambience.setVolume(Number(volume.value) / 100);
    if (ambience.on && Number(volume.value) > 0) ambience.start();
    sync();
  });
  for (const channel of channels) {
    listen(channel.input, 'input', () => {
      const level = Number(channel.input.value);
      ambience.setLevel(channel.kind, level, false);
      if (ambience.on && ambience.volume > 0 && level > 0 && (channel.kind !== 'music' || ambience.musicOn)) ambience.start();
      sync();
    });
    listen(channel.input, 'change', () => {
      ambience.setLevel(channel.kind, Number(channel.input.value), true);
      sync();
    });
  }
  listen(document, 'pointerdown', event => { if (!panel.hidden && !contains(event.target)) close(); });
  listen(document, 'focusin', event => { if (!panel.hidden && !contains(event.target)) close(); });
  listen(window, 'blur', () => close());
  listen(panel, 'focusout', event => {
    if (event.relatedTarget && contains(event.relatedTarget)) return;
    // Let the focus transition finish. Tabbing into browser chrome has no
    // document focusin event, while clicking a child first blurs this panel.
    setTimeout(() => { if (!disposed && !panel.hidden && !contains(document.activeElement)) close(); }, 0);
  });

  sync();
  return {
    sync, close,
    dispose() {
      if (disposed) return;
      close();
      listeners.splice(0).forEach(remove => remove());
      disposed = true;
    },
  };
}
