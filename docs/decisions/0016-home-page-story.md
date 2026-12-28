# 16. The home page tells the story by scrolling

Date: 2026-12-27. Status: built, waiting for Mark to approve it for the live site.

## What it does

One post travels as the visitor scrolls: the hero shows status screens from WhatsApp, Instagram and Facebook, an offer is picked, it becomes the visitor's Status, twelve contacts' phones light up as the segments of a Status ring, the screenshot turns over into a reward, and the sign-up button lands on the phone's screen. The button is one element throughout, so it is always reachable and there is only one main action.

The story speaks to the person who shares, as the old page did. "For business" in the header leads to the business section.

## Choices

- **three.js alone.** Scroll position maps to one number, 0 to 4, and `poses.ts` and `scene.ts` place everything from it. React Three Fiber, GSAP and Lenis would add weight for Nigerian mobile networks without adding anything the page needs. Scrolling stays the phone's own.
- **It draws only while something moves**, and lowers its sharpness if frames are slow.
- **Pictures stand in** until the scene loads, and for good when there is no WebGL or the person saves data. With reduced motion or no scripts, the page is five plain sections.
- **No amounts, business names or numbers of views.** Everything shown is marked as an example.

## Changing it

After a change to the scene, run `node scripts/story-stills.mjs` against a running copy to redraw the pictures in `public/story`. The media queries in `story.css` and `story.tsx` must match.

## Open

- **Instagram and Facebook are in the hero at Mark's request (2026-12-27), but campaigns run on WhatsApp Status only.** Add them as campaign channels, or say so on the page, before relying on it.
- The three screens are redrawn in `apps.ts` with made-up names. The footer first said the apps belong to Meta; Mark replaced the whole footer on 2026-12-28 with a copyright line and contact details, so that line and the Terms and Privacy links are gone from the home page. The form people fill in after signing up still links to both. The Instagram wordmark is from the `logos` icon set (CC0). Check Meta's brand rules before paid promotion.
- The food picture is cropped from Mark's mockup. Replace `public/story/jollof.webp` with a photo the company has the rights to.
