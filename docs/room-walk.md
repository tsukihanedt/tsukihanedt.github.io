# Study walking and shelf interaction

The homepage enables walking in the study. Click clear floor to move; click the
character to stop at a supported pose. On the first visit in a tab, a single
deterministic outward-and-return demonstration runs unless the visitor interacts
or requests reduced motion. `?roomwalk=0` disables walking.

The controller composes the pinned start, turn, loop and stop clips, conservative
scene clearance, and fixed-length terrain correction. Loop root travel follows
a stance-ankle distance curve sampled from the actual rig rather than a linear
slide. Turns use shorter timing and a small head/chest lead. No mesh or bone
scaling is changed. This is not a full motion-matching animation database.

Click a named spine, the bookcase, or the header button to pull a volume and
read in the room. Closing the reader returns the volume. The separate static
bookshelf URL remains available as a direct-reading fallback.

Run `node --test tests/*.test.mjs`. Tests include actual-rig stance drift,
terrain penetration, obstacle clearance, route reversal and stop behavior,
startup, reader and extraction checks. The bathroom is a separate scene;
cross-scene navigation and sitting are not implemented.
