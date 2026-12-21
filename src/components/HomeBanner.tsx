import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import AddRounded from '@mui/icons-material/AddRounded';
import KeyRounded from '@mui/icons-material/KeyRounded';

// Free photos from Unsplash (unsplash.com/license), loaded from its image CDN at the size shown.
export const unsplash = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
export const PHOTOS = {
  hero: '1699058455521-2d3d52e04861', // golfer at dusk, standing right of centre
  dusk: '1696104470342-b1ed3afe8381', // golfer at golden hour
  flag: '1638961500056-155a2c53e328', // red flag on the green
  green: '1709525617656-5498eefc7d03', // green in low sun
  links: '1780702828814-b9ac93cf01a9', // links course with bunkers
  shadows: '1779565292035-dd2942f7883c', // fairway with long evening shadows
  swing: '1611374243147-44a702c2d44c', // golfer on the tee, blue sky
  lush: '1758190153146-a1507e2e000d', // green course and trees
  woman: '1701428180979-67cf3a5c6ad1', // golfer at the top of her swing
  sunrise: '1709525617237-778500c895a8', // sun over a fairway
  trees: '1716464968470-c2162dd998e4', // green ringed by trees
};

/** A photo banner with a headline: the home page's, and smaller on other pages. */
export function PhotoBanner({ photo, eyebrow, title, sub, children, small }: { photo: string; eyebrow: string; title: string; sub: string; children?: ReactNode; small?: boolean }) {
  return (
    <section
      className="relative mb-5 overflow-hidden rounded-2xl text-white"
      style={{ backgroundImage: `${shade}, url(${unsplash(photo, 1600)})`, backgroundSize: 'cover', backgroundPosition: 'center 40%' }}
    >
      <div className={'flex max-w-xl flex-col justify-center gap-4 p-6 sm:p-10 ' + (small ? 'min-h-[200px] sm:min-h-[240px]' : 'min-h-[300px] sm:min-h-[360px]')}>
        <p className="font-game text-lg tracking-wide text-gold-l">{eyebrow}</p>
        <h1 className={'font-game leading-[0.95] ' + (small ? 'text-4xl sm:text-6xl' : 'text-5xl sm:text-7xl')}>{title}</h1>
        <p className="max-w-md text-base text-white/85 sm:text-lg">{sub}</p>
        {children}
      </div>
    </section>
  );
}

const shade = 'linear-gradient(90deg, rgba(4,14,9,.88) 0%, rgba(4,14,9,.55) 45%, rgba(4,14,9,.05) 100%)';

/** The home page's big banner: a photo, the headline and the two ways in. */
export function HomeBanner({ onJoin }: { onJoin: () => void }) {
  return (
    <PhotoBanner photo={PHOTOS.hero} eyebrow="Host a round" title="New tournament" sub="Pick a course, a format and your field. Up to 144 golfers, scored live hole by hole.">
        <div className="mt-2 flex flex-wrap gap-3">
          <RouterLink to="/new" className="game-btn bg-gold text-[#0b1a12] hover:bg-gold-l">
            <AddRounded /> Create tournament
          </RouterLink>
          <button type="button" onClick={onJoin} className="game-btn border border-white/60 bg-black/30 text-white hover:bg-black/50">
            <KeyRounded /> Join with code
          </button>
        </div>
    </PhotoBanner>
  );
}

/** A photo tile linking to one way of using the app. */
export function ModeTile({ to, photo, kicker, title, sub, live }: { to: string; photo: string; kicker: string; title: string; sub: ReactNode; live?: boolean }) {
  const cls = 'group relative flex min-h-[150px] flex-col justify-end overflow-hidden rounded-xl p-4 text-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-gold';
  const body = (
    <>
      <span aria-hidden="true" className="absolute inset-0 bg-cover bg-center transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" style={{ backgroundImage: `url(${unsplash(photo, 600)})` }} />
      <span aria-hidden="true" className={'absolute inset-0 ' + (live ? 'bg-gradient-to-t from-[#5c0714]/95 via-[#5c0714]/55 to-transparent' : 'bg-gradient-to-t from-black/90 via-black/45 to-transparent')} />
      <span className="relative flex items-center gap-1.5 text-xs font-semibold tracking-wide text-white/85">
        {live && <span className="h-2 w-2 rounded-full bg-white motion-safe:animate-pulse" />}
        {kicker}
      </span>
      <span className="relative mt-1 line-clamp-2 font-game text-2xl leading-tight">{title}</span>
      <span className="relative mt-0.5 truncate text-sm text-white/80">{sub}</span>
    </>
  );
  // A jump within the page is a plain link; routes go through the router.
  return to.startsWith('#') ? <a href={to} className={cls}>{body}</a> : <RouterLink to={to} className={cls}>{body}</RouterLink>;
}
