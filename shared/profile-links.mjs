const providers = {
  TWITTER: { label: 'X / Twitter', icon: 'twitter', hosts: ['x.com', 'twitter.com'], base: 'https://x.com/' },
  TWITCH: { label: 'Twitch', icon: 'twitch', hosts: ['twitch.tv'], base: 'https://www.twitch.tv/' },
  STEAM: { label: 'Steam', icon: 'steam', hosts: ['steamcommunity.com'] },
  DISCORD: { label: 'Discord', icon: 'discord', hosts: ['discord.com', 'discordapp.com'] },
  XBOX: { label: 'Xbox', icon: 'xbox', hosts: ['xbox.com'] },
  EPIC: { label: 'Epic Games', icon: 'epic', hosts: ['epicgames.com'] },
  BATTLENET: { label: 'Battle.net', icon: 'battlenet', hosts: ['battle.net'] },
  RIOT: { label: 'Riot Games', icon: 'riot', hosts: ['riotgames.com'] },
  MIXER: { label: 'Mixer', icon: 'mixer', hosts: ['mixer.com'] },
};

export function profileLinks(authorizations) {
  const links = new Map();
  for (const entry of authorizations ?? []) {
    const provider = Object.hasOwn(providers, entry?.type) ? providers[entry.type] : null;
    if (!provider) continue;
    const handle = typeof entry.externalUsername === 'string' ? entry.externalUsername.trim() : '';
    let url = '';
    if (typeof entry.url === 'string' && entry.url) {
      try {
        const target = new URL(entry.url);
        const host = target.hostname.replace(/^www\./, '');
        if (target.protocol === 'https:' && !target.username && !target.password && !target.port && provider.hosts.includes(host)) {
          url = target.href;
        }
      } catch {}
    }
    const username = handle.replace(/^@/, '');
    if (!url && provider.base && /^[a-z0-9_]{1,30}$/i.test(username)) url = provider.base + username;
    if (handle || url) links.set(entry.type, { label: provider.label, icon: provider.icon, handle, url });
  }
  return [...links.values()];
}
