// Only the isolated browser fixture aliases Next navigation to this event.
export function useRouter(){return {refresh(){window.dispatchEvent(new Event("qa:refresh"));}};}
