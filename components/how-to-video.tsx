type HowToVideoProps = {
  id: string
  title: string
  description: string
  src: string
  poster: string
  captions: string
}

export function HowToVideo({
  id,
  title,
  description,
  src,
  poster,
  captions,
}: HowToVideoProps) {
  const descriptionId = `${id}-description`

  return (
    <figure className="rounded-lg bg-white p-6 shadow">
      <h3 className="mb-2 text-xl font-bold">{title}</h3>
      <p id={descriptionId} className="mb-4 text-gray-600">
        {description}
      </p>
      <div className="mx-auto w-full max-w-[280px] overflow-hidden rounded-lg bg-black">
        <video
          className="aspect-[9/16] h-auto w-full"
          controls
          playsInline
          preload="metadata"
          poster={poster}
          aria-label={title}
          aria-describedby={descriptionId}
        >
          <source src={src} type="video/mp4" />
          <track kind="captions" src={captions} srcLang="en" label="English" default />
        </video>
      </div>
    </figure>
  )
}
