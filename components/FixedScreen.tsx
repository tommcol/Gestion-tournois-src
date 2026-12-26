import React, { useLayoutEffect, useRef, useState } from 'react';

export default function FixedScreen({ width, height, children }: React.PropsWithChildren<{ width: number; height: number }>) {
  const viewport = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const fit = () => setScale(Math.min(element.clientWidth / width, element.clientHeight / height));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, height]);

  return <div ref={viewport} className="fixed-screen">
    <div className="fixed-screen-canvas" style={{
      width, height,
      '--screen-height': `${height}px`,
      transform: `translate(-50%, -50%) scale(${scale})`,
    } as React.CSSProperties}>{children}</div>
  </div>;
}
