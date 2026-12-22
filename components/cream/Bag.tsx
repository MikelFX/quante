/** Our shopping bag for a wait or an empty place (public/home/bag-*.svg; it walks by itself and stands
 *  still with reduced motion). Decorative: the words beside it say what is going on. */
export function Bag({ color = 'orange', size = 150 }: { color?: 'orange' | 'pink' | 'green' | 'yellow' | 'blue' | 'lilac'; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="q-bag" src={`/home/bag-${color}.svg`} alt="" width={size} height={Math.round(size * 0.955)} style={{ width: size, height: 'auto' }} />
}
