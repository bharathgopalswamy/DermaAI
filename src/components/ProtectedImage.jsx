import { useEffect, useState } from "react";
import API, { apiPath } from "../api/axios";

/**
 * Scan images are private, so a plain <img src> can't load them (it can't
 * send the login token). This fetches the image with the token and shows
 * it from a temporary local URL, released when the component goes away.
 */
function ProtectedImage({ src, alt, className, fallback = "Image not available" }) {
  const [state, setState] = useState({ src: null, url: null, failed: false });

  useEffect(() => {
    if (!src) return undefined;
    let objectUrl = null;
    let cancelled = false;
    API.get(apiPath(src), { responseType: "blob" })
      .then((response) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(response.data);
        setState({ src, url: objectUrl, failed: false });
      })
      .catch(() => !cancelled && setState({ src, url: null, failed: true }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (!src || (state.src === src && state.failed)) {
    return <div className={`${className || ""} image-unavailable`} role="img" aria-label={alt}>{fallback}</div>;
  }
  if (state.src !== src || !state.url) {
    return <div className={`${className || ""} image-loading`} role="img" aria-label={`${alt} (loading)`} />;
  }
  return <img src={state.url} alt={alt} className={className} />;
}

export default ProtectedImage;
