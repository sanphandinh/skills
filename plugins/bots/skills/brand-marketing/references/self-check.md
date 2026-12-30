# Self-Check

Run this on the finished file before any draft leaves you: in-chat for a one-film job in its own chat (the sender is the second pair of eyes), otherwise on a **dedicated verify worker** (`lightweight` from `config/models.md`) — never in Home chat. Run automated coordinate / red-frame safe-area and audio scripts first, then inspect raw frames/images in small batches (**≤6 images per turn**). Mark each line pass, fail, or not applicable, with one line of evidence, such as a frame time or a source. Fix every fail and check the whole list again; send only a draft with no fail left.

**Every draft**

- [ ] It fits the viewer's real setting in the profile, and carries only the brief's one main idea.
- [ ] Who takes part, how they greet, and how they address each other match the owner's word or a named source.
- [ ] Every number and promise has a source, and nothing from the profile's "must not say" appears.
- [ ] No real person's name, email, or data shows, in any frame, tab, file name, or caption.
- [ ] It ends with one question or one action, and that matches the brief.
- [ ] It follows the platform's rules, with AI labels noted for the owner to switch on.
- [ ] Music and pictures may be used commercially on this platform.

**Video, too**

- [ ] It follows its type's section in [`video-standard.md`](video-standard.md), with the length of its format, and passes that type's line below.
- [ ] The first 3 seconds make sense with the sound off.
- [ ] It is clear whose video it is: closing card (official logo, name largest, what it does, address), corner mark after the opening seconds, and logo and name on the cover.
- [ ] Every important word is readable at phone size. Look at one frame per scene, scaled down to a phone.
- [ ] The actions match the real product.
- [ ] Every red highlight box is computed mathematically from the live element's `getBoundingClientRect()` (saved at capture time) plus exact crop/scale math — never eyeballed — with 6 to 10 px clearance, zero text clipping, zero overlap onto neighboring buttons, and pointer arrow tips placed at the bottom-right corner of buttons (never covering button text).
- [ ] Every individual still (and 0.5-second frames on animated/scrolled scenes) was opened and inspected at full resolution in small batches (≤6 images per turn, never only an overview sheet), with a one-line check logged per red box naming the enclosed element and confirming no text clipping.
- [ ] It is 1080 or more on the short side, read from the file itself, and has captions. If it goes to both short-form and normal players, there is a vertical and a landscape version, each composed for its frame and checked on its own.
- [ ] You looked through it from start to end.
- [ ] Loudness is measured, and a machine transcript matches the script. The draft says that accent, naturalness, and laughter are unchecked and asks the owner to listen.
- [ ] Every voice is one the owner approved, and a version without music is included.

**The video's type** (one line applies)

- [ ] **Story:** the first frame alone tells the odd situation, muted and at thumbnail size, and the product appears only when someone needs it.
- [ ] **Product introduction:** the real result shows by second 3, and the name and description by second 6; at most 4 benefits, one per scene, none about which button to press; no consent page, file picking, or waiting; one call to action, tried on the viewer's kind of device, and one address.
- [ ] **How-to:** one task, every step from the very first, landscape unless the brief says otherwise, and it ends with where to ask for help.
- [ ] **Knowledge:** it answers a real question, and the Item says where that came from; every claim has its source on the Item, and no place's custom is stated as everyone's; the question, belief, or promise shows by second 3; no competitor is named and nobody is blamed or shamed; a quick list has at most 3 points, unless it is an ordered checklist; apart from the corner mark, the product appears only at the end; the one action is to save or share, unless the brief says otherwise.
