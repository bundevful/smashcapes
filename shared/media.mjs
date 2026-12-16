export function imageUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^\s]+$/i.test(value)) return '';
  try {
    const url = new URL(value);
    return url.username || url.password ? '' : value;
  } catch {
    return '';
  }
}

export function pickImage(images, preferred) {
  const available = (images ?? []).filter(image => imageUrl(image?.url));
  for (const type of preferred) {
    const group = available.filter(image => image.type === type);
    if (group.length) return group[0].url;
  }
  return available[0]?.url ?? '';
}

export function imagePair(event) {
  const own = event?.images ?? [];
  const tournament = event?.tournament?.images ?? [];
  const thumbnail = pickImage(own, ['profile', 'logo', 'thumbnail']) ||
    pickImage(tournament, ['profile', 'logo', 'thumbnail', 'banner']);
  const banner = [...own, ...tournament].find(image => image?.type === 'banner' && imageUrl(image.url));
  return { thumbnail, banner: banner?.url ?? '' };
}
