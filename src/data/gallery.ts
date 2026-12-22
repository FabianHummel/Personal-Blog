export interface GalleryImage {
  src: string;
  width: number;
  height: number;
}

export const galleryData = {
  'old-art-book': [
    { src: 'old-art-book/jack-russel-terrier.jpeg', width: 2586, height: 3921 },
    { src: 'old-art-book/havaneser.jpeg', width: 2616, height: 3860 },
    { src: 'old-art-book/hase.jpeg', width: 2625, height: 3947 },
    { src: 'old-art-book/leopard.jpeg', width: 2641, height: 3816 },
    { src: 'old-art-book/loewe.jpeg', width: 3934, height: 2539 },
    { src: 'old-art-book/zwergspitz.jpeg', width: 2629, height: 3909 },
    { src: 'old-art-book/adler.jpeg', width: 2608, height: 3856 },
    { src: 'old-art-book/huetehund.jpeg', width: 2603, height: 3921 },
    { src: 'old-art-book/schwert.jpeg', width: 2521, height: 3816 },
    { src: 'old-art-book/wolf.jpeg', width: 2635, height: 3951 },
    { src: 'old-art-book/schildkroete.jpeg', width: 3492, height: 2991 },
  ],
  sketchbook: [
    { src: 'sketchbook/anime-boy-1.jpeg', width: 2840, height: 3021 },
    { src: 'sketchbook/anime-boy-2.jpeg', width: 2752, height: 3718 },
    { src: 'sketchbook/anime-boy-3.jpeg', width: 2404, height: 3417 },
    { src: 'sketchbook/anime-girl-1.jpeg', width: 2764, height: 3563 },
    { src: 'sketchbook/boy-1.jpeg', width: 2594, height: 3667 },
    { src: 'sketchbook/boy-2.jpeg', width: 2146, height: 3394 },
    { src: 'sketchbook/your-side.jpeg', width: 2625, height: 3606 },
  ],
  'furry-art': [
    { src: 'furry-book/badger.jpeg', width: 3059, height: 4082 },
    { src: 'furry-book/kyle.jpeg', width: 3281, height: 4792 },
    { src: 'furry-book/viktor.jpeg', width: 3018, height: 4670 },
    { src: 'furry-book/rorschach.jpeg', width: 3000, height: 4000 },
    { src: 'furry-book/sina.jpeg', width: 2785, height: 3945 },
    { src: 'furry-book/skira-mit-katze.jpeg', width: 1822, height: 2733 },
    { src: 'furry-book/chris-zwanziger.jpeg', width: 2647, height: 3970 },
    { src: 'furry-book/mued-zwanziger.jpeg', width: 2421, height: 3129 },
    { src: 'furry-book/simmmie-zwanziger.jpeg', width: 3000, height: 4000 },
  ],
} satisfies Record<string, GalleryImage[]>;
