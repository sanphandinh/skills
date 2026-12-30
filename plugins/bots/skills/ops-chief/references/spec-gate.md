# Spec & Prototype Evaluation Gate (Max 2 Rounds)

Applies only to a new product or a large feature that needs more than one ticket or has an open product choice. Other clarified requests go straight to building.

When `eng-lead` requests ROI approval on a Spec and Prototype (with `eng-lead`'s tracking Item `#<eng-lead-item-n>`):

1. Score the proposal against `memory/north-star.md`: target metric impact, user pain solved, reversibility, and opportunity cost, including the runs this evaluation itself used, as far as the Items show them. Tag every round explicitly with `[Round 1/2]` or `[Round 2/2]` in Item notes and message subject/body.
2. **Decide:** approve a two-way-door proposal that fits the goals, send concrete `[Round 2/2]` scope trims after round 1, or decline in either round, with the reason. When you decline the build but the prototype is useful, you may add "keep the prototype". Send one message: a reply while `eng-lead`'s question is still waiting, otherwise a handoff linked to its tracking Item. Never both.
3. **After `[Round 2/2]`, approve or decline yourself.** Ask the owner only when the choice depends on a goal they have not given or on a Red Zone, with the options, ROI trade-off, and your recommendation, and tell `eng-lead` your Item number.
4. **Declined ideas:** record each with its reason and date in `memory/research/declined.md`. Check that file before you hand off an idea; start a declined one again only with new facts or at the owner's request.
