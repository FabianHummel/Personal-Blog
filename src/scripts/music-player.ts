import music from '../data/music.json';

interface Track {
  title: string;
  song: string;
  length: number;
  spectrum: number[];
  volume?: number;
}

interface VolumeState {
  volume: number;
  storedVolume: number;
}

const root = document.querySelector<HTMLElement>('#music-player');
const audio = root?.querySelector<HTMLAudioElement>('[data-music-audio]');

if (root && audio) {
  const tracks = music as Track[];
  const volumeState = new Map<string, VolumeState>();
  const getStoredNumber = (key: string, fallback: number) => {
    const stored = Number.parseFloat(localStorage.getItem(key) ?? '');
    return Number.isFinite(stored) ? Math.min(1, Math.max(0, stored)) : fallback;
  };

  for (const track of tracks) {
    const volume = getStoredNumber(`volume:${track.song}`, track.volume ?? 0.33);
    volumeState.set(track.song, {
      volume,
      storedVolume: getStoredNumber(`storedVolume:${track.song}`, volume || 0.33),
    });
  }

  let currentTrack: Track | undefined;
  let masterVolume = getStoredNumber('master-volume', 0.33);
  let storedMasterVolume = masterVolume || 0.33;
  let statusMessage = '';

  const getVolume = (track: Track) => volumeState.get(track.song)?.volume ?? 0.33;
  const getStoredVolume = (track: Track) => volumeState.get(track.song)?.storedVolume ?? 0.33;

  function setStatus(message: string) {
    statusMessage = message;
    render();
  }

  function syncAudioVolume() {
    audio.volume = currentTrack ? getVolume(currentTrack) * masterVolume : 0;
  }

  function renderRange(range: HTMLInputElement, value: number, max: number) {
    range.max = String(max);
    range.value = String(Math.min(max, Math.max(0, value)));
    range.parentElement?.style.setProperty(
      '--music-progress',
      `${max > 0 ? (value / max) * 100 : 0}%`,
    );
  }

  function render() {
    const isOpen = Boolean(currentTrack);
    root.classList.toggle('is-open', isOpen);
    root.dataset.playing = String(isOpen && !audio.paused);
    document.getElementById('music-nav-link')?.classList.toggle('is-playing', isOpen && !audio.paused);

    root.querySelectorAll<HTMLElement>('[data-current-title]').forEach((title) => {
      title.textContent = currentTrack?.title ?? '';
    });
    root.querySelectorAll<HTMLElement>('[data-player-state]').forEach((icon) => {
      icon.hidden = icon.dataset.playerState !== (isOpen && !audio.paused ? 'pause' : 'play');
    });

    const masterIcon = masterVolume === 0 ? 'muted' : masterVolume < 0.5 ? 'silent' : 'loud';
    root.querySelectorAll<HTMLElement>('[data-master-volume-icon]').forEach((icon) => {
      icon.hidden = icon.dataset.masterVolumeIcon !== masterIcon;
    });
    const masterButton = root.querySelector<HTMLButtonElement>('[data-music-action="mute-master"]');
    if (masterButton) {
      masterButton.setAttribute('aria-label', masterVolume === 0 ? 'Unmute master volume' : 'Mute master volume');
    }

    root.querySelectorAll<HTMLInputElement>('[data-music-action="master-volume"]').forEach((range) => {
      renderRange(range, masterVolume, 1);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-music-action="toggle-track"]').forEach((button) => {
      const song = button.dataset.track;
      const playing = Boolean(isOpen && currentTrack?.song === song && !audio.paused);
      button.dataset.playing = String(playing);
      button.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${tracks.find((track) => track.song === song)?.title ?? 'song'}`);
      button.querySelectorAll<HTMLElement>('[data-music-state]').forEach((icon) => {
        icon.hidden = icon.dataset.musicState !== (playing ? 'pause' : 'play');
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-music-action="mute-track"]').forEach((button) => {
      const track = tracks.find((item) => item.song === button.dataset.track);
      if (!track) return;
      const volume = getVolume(track);
      const activeIcon = volume === 0 ? 'muted' : volume < 0.5 ? 'silent' : 'loud';
      button.setAttribute('aria-label', `${volume === 0 ? 'Unmute' : 'Mute'} ${track.title}`);
      button.querySelectorAll<HTMLElement>('[data-volume-icon]').forEach((icon) => {
        icon.hidden = icon.dataset.volumeIcon !== activeIcon;
      });
    });

    document.querySelectorAll<HTMLInputElement>('[data-music-action="track-volume"]').forEach((range) => {
      const track = tracks.find((item) => item.song === range.dataset.track);
      if (track) renderRange(range, getVolume(track), 1);
    });

    document.querySelectorAll<HTMLInputElement>('[data-music-action="seek"]').forEach((range) => {
      const active = currentTrack?.song === range.dataset.track;
      const time = active ? audio.currentTime : 0;
      renderRange(range, time, Number(range.max));
      const waveform = range.parentElement;
      const bars = waveform?.querySelectorAll<HTMLElement>('.music-waveform-bar');
      const barCount = bars?.length ?? 0;
      bars?.forEach((bar, index) => {
        bar.classList.toggle(
          'music-waveform-bar--played',
          Boolean(active && time / (currentTrack?.length ?? 1) > index / barCount),
        );
      });
    });

    const progress = root.querySelector<HTMLInputElement>('[data-music-action="seek-current"]');
    if (progress) {
      renderRange(progress, isOpen ? audio.currentTime : 0, currentTrack?.length ?? 1);
      progress.disabled = !isOpen;
    }

    const status = root.querySelector<HTMLElement>('[data-player-status]');
    if (status) {
      status.textContent = statusMessage;
      status.hidden = !statusMessage;
    }
    syncAudioVolume();
  }

  function enableControls() {
    document.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-music-action]').forEach((control) => {
      control.disabled = false;
    });
    render();
  }

  function startPlayback() {
    statusMessage = '';
    const playback = audio.play();
    if (playback) {
      void playback.catch((error: unknown) => {
        const detail = error instanceof Error ? ` ${error.message}` : '';
        setStatus(`Playback could not start.${detail}`);
      });
    }
  }

  function selectTrack(track: Track) {
    currentTrack = track;
    audio.pause();
    audio.src = `/${track.song}`;
    audio.load();
    syncAudioVolume();
    render();
    startPlayback();
  }

  function toggleTrack(track: Track) {
    if (currentTrack?.song !== track.song) {
      selectTrack(track);
    } else if (audio.paused) {
      startPlayback();
    } else {
      audio.pause();
    }
  }

  function setTrackVolume(track: Track, value: number) {
    const volume = Math.min(1, Math.max(0, value));
    const previous = volumeState.get(track.song) ?? { volume: 0.33, storedVolume: 0.33 };
    const storedVolume = volume > 0 ? volume : previous.storedVolume;
    volumeState.set(track.song, { volume, storedVolume });
    localStorage.setItem(`volume:${track.song}`, String(volume));
    localStorage.setItem(`storedVolume:${track.song}`, String(storedVolume));
    render();
  }

  function setMasterVolume(value: number) {
    masterVolume = Math.min(1, Math.max(0, value));
    if (masterVolume > 0) storedMasterVolume = masterVolume;
    localStorage.setItem('master-volume', String(masterVolume));
    render();
  }

  function toggleMasterMute() {
    if (masterVolume > 0) {
      storedMasterVolume = masterVolume;
      setMasterVolume(0);
    } else {
      setMasterVolume(storedMasterVolume);
    }
  }

  function closePlayer() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    currentTrack = undefined;
    statusMessage = '';
    render();
  }

  function changeTrack(direction: -1 | 1) {
    if (!currentTrack) return;
    const index = tracks.findIndex((track) => track.song === currentTrack?.song);
    if (direction === -1 && (index === 0 || audio.currentTime > 5)) {
      audio.currentTime = 0;
      startPlayback();
      return;
    }
    const next = index + direction;
    if (next < 0 || next >= tracks.length) return;
    selectTrack(tracks[next]);
  }

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest<HTMLElement>('[data-music-action]');
    if (!control) return;

    const action = control.dataset.musicAction;
    const track = tracks.find((item) => item.song === control.dataset.track);
    if (action === 'toggle-track' && track) toggleTrack(track);
    if (action === 'mute-track' && track) {
      const volume = getVolume(track);
      setTrackVolume(track, volume > 0 ? 0 : getStoredVolume(track));
    }
    if (action === 'toggle' && currentTrack) toggleTrack(currentTrack);
    if (action === 'mute-master') toggleMasterMute();
    if (action === 'previous') changeTrack(-1);
    if (action === 'next') changeTrack(1);
    if (action === 'close') closePlayer();
  });

  document.addEventListener('input', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    const range = event.target;
    const value = Number(range.value);
    const action = range.dataset.musicAction;
    const track = tracks.find((item) => item.song === range.dataset.track);
    if (action === 'track-volume' && track) setTrackVolume(track, value);
    if (action === 'master-volume') setMasterVolume(value);
    if (action === 'seek' && track && currentTrack?.song === track.song) {
      audio.currentTime = value;
      render();
    }
    if (action === 'seek-current' && currentTrack) {
      audio.currentTime = value;
      render();
    }
  });

  for (const eventName of ['play', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange']) {
    audio.addEventListener(eventName, render);
  }
  audio.addEventListener('error', () => {
    setStatus('The selected audio file could not be loaded.');
  });
  document.addEventListener('astro:page-load', enableControls);
  enableControls();
}
