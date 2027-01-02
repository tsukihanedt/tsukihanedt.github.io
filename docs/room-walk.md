# Room walking preview

Open `?roomwalk=1` or choose **全屋走步** in the header. Click a visible clear
floor or rug point to walk; click the avatar to stop at a supported pose.
The floating button returns along the recorded reversible path to the starting
point. The ordinary room remains available via **退出走步**.

The controller composes the existing authored start, turn, loop and stop clips,
not a position tween or teleport. The planner uses a conservative snapshot of
room meshes and swept bounds for movable furniture. Targets that cannot be
safely fitted are refused. A fixed-length two-bone correction handles the
lower wood floor and raised rug; a conservative transition ramp avoids driving
shoe geometry through the rug edge. No source mesh or bone scale is changed.

This is a preview for the study, not a route through the separate bathroom
scene. Furniture interaction pauses motion first. Reduced-motion and hidden
tabs suspend playback. It does not implement sitting, hand IK, or object
interaction while walking. Browser GPU and touch behavior require separate
device checks.

Run `node --test tests/room-walk.test.mjs` from `site`. The headless fixture
constructs the real room from its source with conservative box bounds for
rounded furniture. Tests load the exact pinned GLB and gait data, exercise
multi-leg walks, reversals and safe stops, and sample shoe penetration and
body envelope. This is not a GPU rendering test.
