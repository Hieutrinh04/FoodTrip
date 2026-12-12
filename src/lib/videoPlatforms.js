import { FacebookLogo, InstagramLogo, TiktokLogo, YoutubeLogo } from '@phosphor-icons/react'

/** The platforms a shared video link can come from (see parseVideoUrl), with a name and an icon. */
export const PLATFORMS = {
  tiktok: { label: 'TikTok', icon: TiktokLogo },
  youtube: { label: 'YouTube', icon: YoutubeLogo },
  facebook: { label: 'Facebook', icon: FacebookLogo },
  instagram: { label: 'Instagram', icon: InstagramLogo },
}
