# 15. Several files in a campaign, and smaller videos

Date: 2026-12-27. Status: Mark decided that a campaign can have several images and videos, that each publisher chooses one to post, and that large videos are made smaller on upload. The limits below were chosen while building it.

- **Up to 5 files**, because the free storage holds 1 GB. The first one is the cover.
- **One post, one file, one proof, one reward.** The person chooses when they accept, and `placements.creative_asset_id` and the agreed copy hold that choice.
- A business can add, remove and reorder files while a campaign runs. That waits for review like other content (decision 14). Files taken out stay for people who chose them (`campaign_creatives.is_current` is false).
- **Videos over 4 MB** are converted in the browser before upload: at most 1280 pixels on the long side, 30 frames a second, H.264 in MP4, about 2 Mbps or less so that it fits in 16 MB. This costs nothing, uses less of the business's data, and needs no video server. iPhone MOV files are always converted. Location and device details are dropped.
- It uses the `mediabunny` library, which loads only when a video needs it.
- If a browser cannot convert a video, an MP4 up to 16 MB is sent as it is. Otherwise the person is asked to use a newer phone or computer, or a smaller file. Sound is never dropped quietly.
