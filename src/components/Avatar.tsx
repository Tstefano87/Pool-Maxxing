export function Avatar({ name, photo, size, border }: { name: string; photo?: string; size: number; border: string }) {
  const style = { width: size, height: size, borderColor: border };
  if (photo)
    return (
      <div className="shrink-0 overflow-hidden rounded-full border-2" style={style}>
        <img src={photo} alt="" className="h-full w-full object-cover" />
      </div>
    );
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full border-2 bg-bg3 font-display text-gold"
      style={{ ...style, fontSize: size * 0.42 }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}
