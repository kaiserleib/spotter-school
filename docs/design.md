# Game Design — Spotter School

> **This is a fill-in template.** Replace every *italic prompt* with the real design before any ticket is written, and delete this note. Write numbers, not adjectives: tickets and tests are cut from this document, and a subagent can implement "1.0 s of invulnerability" but not "a short grace period". Mark what is in the first playable with *(MVP)*.

*One paragraph: what the game is, the platform (phones first, browser-developed), and two or three inspirations with what is taken from each.*

**Design pillars**
1. *Three or four statements the design is checked against. The first one is almost always "one thumb": name the single input.*
2. *…*

---

## Controls

*One row per input device. The scaffold's input module already gives a floating stick (touch), mouse-follow and keys as one `Intent { x, y, targetX, targetY, action }`; say what each axis and the action edge do in this game.*

| Platform | Input | Behavior |
|---|---|---|
| Mobile | Floating virtual stick | *…* |
| Mobile | Pause button | Top corner, inside the safe area, 44 px tap target. Auto-pause on app background. |
| Desktop | Mouse / trackpad | *…* |
| Desktop | Arrow keys / WASD, Space / Enter | *…* |
| Desktop | Esc / P | Pause |

## The run

*What a session is, start to finish, as a numbered list: where it starts, how long it lasts, how it ends, what carries over. State the target session length in minutes.*

### Death and damage
*Lives or health, what a hit costs, invulnerability time, what ends the run, what is kept.*

## Playfield

*The scaffold's playfield is 240 × 400 logical px, portrait, with HUD bands outside it on tall phones. Describe what moves, where things enter and leave, the margins the player is kept inside.*

## Core mechanics

*One section per mechanic (the thing the player does, the thing that makes this game different). For each: the rule in a sentence, then a table of numbers.*

## Entities

*One table per family (player, enemies or obstacles, pickups, projectiles…). Every row is something a ticket will build. Give sizes and hitbox radii in px, speeds in px/s, times in seconds.*

| Entity | HP / hits | Movement | Effect | Reward |
|---|---|---|---|---|
| *…* | | | | |

## Levels / content roster

*How content is structured (levels, zones, waves, endless ramp) and the full list. For a scripted level, a timeline table. State the difficulty curve as numbers a bot test can check ("a typical bot clears level 1 with ≥ 1 life in 7 of 10 seeds").*

| Time / stage | Beat |
|---|---|
| *…* | |

### Bosses or set pieces
*If any: phases, HP, attacks, tells.*

## Scoring

*Every source of points, multipliers, what the HUD shows.*

## Meta progression

*What persists between runs (the save): unlocks, currency, records, settings. What RESET PROGRESS erases.*

## Menus and flow

*Screens and how they connect. The scaffold has Boot → Title → Game → Pause / Settings → Results; list what is added (level select, shop…).*

## Audio

*Musical direction, the list of songs (id, mood, tempo) and the list of sound effects (id, when it plays). Ids here become the contract in `src/audio`.*

## Dev moments

*The points in the game worth jumping to with the "jump to moment" flags (`?t=`, and `?level=` if there are levels): they become store screenshots and ad clips, so name the photogenic ones.*

## Out of scope for the first release

*What is deliberately not being built yet.*
