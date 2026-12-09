const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl = '') {
  const input = String(rawUrl || '').trim();
  if (!input) return null;

  try {
    const parsed = new URL(input);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const channelParam = parsed.searchParams.get('channel');
      if (parsed.pathname.includes('/embed/live_stream') && channelParam) {
        return `live_stream:${channelParam}`;
      }
      const vParam = parsed.searchParams.get('v');
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['live', 'embed', 'shorts', 'v'].includes(segments[0])) {
        const candidate = segments[1];
        return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function isYouTubeStreamUrl(url = '') {
  return Boolean(extractYouTubeVideoId(url));
}

export function getYouTubeEmbedUrl(
  url = '',
  { autoplay = true, muted = true, controls = true, noCookie = true } = {}
) {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) return '';
  const domain = noCookie ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com';
  const params = new URLSearchParams({
    autoplay: autoplay ? '1' : '0',
    mute: muted ? '1' : '0',
    controls: controls ? '1' : '0',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
    playsinline: '1'
  });
  if (videoId.startsWith('live_stream:')) {
    params.set('channel', videoId.replace('live_stream:', ''));
    return `${domain}/embed/live_stream?${params.toString()}`;
  }
  return `${domain}/embed/${videoId}?${params.toString()}`;
}

export function getYouTubeThumbnailUrl(url = '') {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId || videoId.startsWith('live_stream:')) return '';
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}
