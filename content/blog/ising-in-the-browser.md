---
title: An Ising model in your browser
date: 2026-11-08
description: The simulation on my projects page is a few lines of JavaScript. This is how it works, and what to try with it.
tags: [Monte Carlo, Statistical mechanics]
papers: [liu2026gradient, brown2023monte]
cover: /gallery/ising-critical.webp
badges: [Tutorial]
links:
  - label: Simulation
    url: /projects#simulation
    icon: play
  - label: Code
    url: https://github.com/xyjoey/PRISM
    icon: github
---

The Ising model is the simplest magnet: a square grid of spins that point up or down, and neighbours that like to agree. Its energy is

$$
E = -J \sum_{\langle i,j \rangle} s_i s_j , \qquad s_i = \pm 1 .
$$

On my [projects page](/projects#simulation), 24,000 of these spins move while you change the temperature.

## The rule

Pick a spin at random, and forget which way it points. If the sum of its four neighbours is $h$, it now points up with the probability

$$
p = \frac{1}{1 + e^{-2Jh/k_BT}}
$$

and down otherwise. This is the *heat bath* rule. Repeated often enough, it visits each state as often as the Boltzmann distribution says. With $J = k_B = 1$, it is one line of code:

```js
spins[i] = Math.random() < 1 / (1 + Math.exp((-2 * h) / T)) ? 1 : -1;
```

There are only five possible values of $h$, so the program works out the five probabilities once and looks them up. That is why a browser can do 24,000 of these updates for every picture.

## What to try

![Almost the whole square has one colour](/gallery/ising-ordered.webp "$T < T_c$") ![Islands of every size](/gallery/ising-critical.webp "$T = T_c$") ![Fine noise](/gallery/ising-disordered.webp "$T > T_c$")

- **Cool down slowly** from $T = 4$. Below the critical temperature $T_c = 2/\ln(1 + \sqrt{2}) \approx 2.27$, one colour wins. At $T = 2$, about 96 of 100 spins agree in the end, from Onsager's and Yang's formula for the magnetisation, $m = (1 - \sinh^{-4}(2/T))^{1/8} \approx 0.91$.
- **Cool down fast**, with *Start again* at $T = 1$. Islands form and grow, but only slowly, because a smooth border between the colours has no reason to move. Sometimes two stripes remain.
- **Stay at $T_c$** and wait. There are islands of every size, and the big ones hardly change. The time that a system of size $L$ needs to forget its state grows as about $L^{2.17}$. Cluster algorithms, which flip whole islands at once, avoid most of this.

> [!NOTE]
> If your device is set to show less motion, the simulation waits until you press *Run*. The slider works without it, too.
