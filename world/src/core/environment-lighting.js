/**
 * Initial PMREM blur for Three r160's 256px scene capture. At that resolution
 * 0.04 radians requests 20 taps per direction; 0.05 and 0.06 exceed the kernel.
 * Lower-blur captures may still pass their own value below this ceiling.
 */
export const SCENE_PMREM_SIGMA = 0.04;
