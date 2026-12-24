---
title: How large a time step does the Schrödinger equation allow?
date: 2026-06-18
updated: 2026-09-02
description: Euler and RK2 blow up at every step size, RK3 and RK4 only above a limit. One number, $E_{\mathrm{max}}\Delta t/\hbar$, tells you where it is.
tags: [Numerics, Quantum mechanics]
papers: [liu2024stability]
---

Take a wave packet, a grid and the Runge–Kutta method that you used in your first programming course. For a while, everything looks fine. Then the screen fills with `nan`. Every year, some students in my exercise class find this out by themselves, so here is what happens and how to choose a time step that works.

## One number per energy

The time-dependent Schrödinger equation is linear:

$$
i\hbar\,\frac{\partial \psi}{\partial t} = H\psi .
$$

In the eigenbasis of $H$, each component evolves on its own and only turns its phase, $\dot\psi = -\frac{iE}{\hbar}\psi$. One step of an explicit Runge–Kutta method of order $p \le 4$ with $p$ stages multiplies this component by the beginning of the exponential series:

$$
R(y) = \sum_{k=0}^{p} \frac{(-iy)^k}{k!}, \qquad y = \frac{E\,\Delta t}{\hbar}.
$$

The exact factor $e^{-iy}$ has absolute value 1. If $|R(y)| > 1$ for a single energy of the grid, this component grows exponentially, even if it starts as a rounding error of size $10^{-16}$.

## Four methods, four answers

The squares of the amplification factors are short enough to write down:

Table 1: Growth per step, and the steps for which it stays below 1.

| Method | $\lvert R(y)\rvert^2$ | Stable for |
|:--|:--|:--|
| Euler | $1 + y^2$ | never |
| RK2 | $1 + \frac{y^4}{4}$ | never |
| RK3 | $1 - \frac{y^4}{12} + \frac{y^6}{36}$ | $\lvert y\rvert \le \sqrt{3} \approx 1.73$ |
| RK4 | $1 - \frac{y^6}{72} + \frac{y^8}{576}$ | $\lvert y\rvert \le 2\sqrt{2} \approx 2.83$ |

Euler and RK2 have no stable step at all. They only fail more slowly when the step is small.

> [!PROOF]- Why RK2 never works
> For $p = 2$, $R(y) = 1 - iy - \frac{y^2}{2}$, so
>
> $$
> |R(y)|^2 = \Bigl(1 - \frac{y^2}{2}\Bigr)^2 + y^2 = 1 + \frac{y^4}{4} > 1 \quad \text{for all } y \ne 0.
> $$

![Amplification factor against E Δt/ħ. The curve of RK2 rises at once, those of RK3 and RK4 cross the value 1 at the square root of 3 and at 2 times the square root of 2, and Crank–Nicolson stays at 1.](/blog/amplification-factors.webp "Amplification per step. A component grows where its curve is above the dashed line.")

## From the energy to the grid

What counts is the largest energy that the *grid* can hold, whether or not the wave packet contains it. With the usual three-point formula for the second derivative, a free particle in one dimension has the energies

$$
E_k = \frac{\hbar^2}{m\,\Delta x^2}\bigl(1 - \cos k\Delta x\bigr) \le \frac{2\hbar^2}{m\,\Delta x^2},
$$

and RK4 is stable if

$$
\Delta t \le \frac{2\sqrt{2}\,\hbar}{E_{\mathrm{max}}} = \sqrt{2}\,\frac{m\,\Delta x^2}{\hbar}.
$$

Half the grid spacing means a quarter of the time step. A potential adds at most its own maximum to $E_{\mathrm{max}}$. In $d$ dimensions, the kinetic part is $d$ times as large.

> [!TIP] A free factor of two
> Only $|E|$ matters, and a constant added to $H$ changes nothing but a global phase. Subtract $E_{\mathrm{max}}/2$, and the energies lie between $-E_{\mathrm{max}}/2$ and $E_{\mathrm{max}}/2$. The largest stable step doubles.

## Try it

This program needs only NumPy. It uses units with $\hbar = m = 1$.

```python title="stability.py"
import numpy as np

n, dx = 400, 0.1
x = (np.arange(n) - n / 2) * dx
e_max = 2 / dx**2

def hamiltonian(psi):
    """Kinetic energy with the three-point formula on a ring"""
    return -(np.roll(psi, 1) - 2 * psi + np.roll(psi, -1)) / (2 * dx**2)

def step(psi, dt, order):
    """One Runge-Kutta step: the beginning of the Taylor series"""
    term = total = psi
    for k in range(1, order + 1):
        term = -1j * dt / k * hamiltonian(term)
        total = total + term
    return total

for y in (1.0, 1.7, 1.8, 2.8, 2.9):
    for order in (2, 3, 4):
        psi = np.exp(-x**2 / 2 + 2j * x)
        psi /= np.linalg.norm(psi)
        with np.errstate(all="ignore"):
            for _ in range(2000):
                psi = step(psi, y / e_max, order)
            print(f"y = {y}  RK{order}  norm = {np.linalg.norm(psi)**2:.6g}")
```

After 2000 steps, the square of the norm should still be 1:

Table 2: Square of the norm after 2000 steps.

| $E_{\mathrm{max}}\Delta t/\hbar$ | RK2 | RK3 | RK4 |
|--:|--:|--:|--:|
| 1.0 | $10^{160}$ | 0.999986 | 1.000000 |
| 1.7 | overflow | 0.999884 | 1.000000 |
| 1.8 | overflow | $10^{25}$ | 1.000000 |
| 2.8 | overflow | overflow | 0.999999 |
| 2.9 | overflow | overflow | $10^{271}$ |

The limits are as sharp as the formulas promise: RK3 fails between 1.7 and 1.8, and RK4 between 2.8 and 2.9.

## Stable is not yet accurate

Below its limit, RK4 loses a little norm: a fraction of about $y^6/72$ in each step, for each component. Over a fixed time, half the step loses 32 times less. Watch the norm of your wave packet, because it is a free test of your program. But do not rescale $\psi$ after each step to keep it at 1. That hides the problem and leaves the wrong phases as they are.

If the limit hurts, use a method without one. **Crank–Nicolson** solves a linear system in each step and has

$$
R(y) = \frac{1 - iy/2}{1 + iy/2}, \qquad |R(y)| = 1 \text{ for all } y.
$$

It keeps the norm for every step size. Its phase is off by about $y^3/12$ per step, so high energies still ask for small steps. The split-step Fourier method conserves the norm as well.

## In short

1. Do not use Euler or RK2 for the Schrödinger equation.
2. Work out $E_{\mathrm{max}}$ of your grid, not of your wave packet.
3. With RK4, stay below $\Delta t = 2.8\,\hbar/E_{\mathrm{max}}$.[^1]
4. Plot the norm against time.

The proofs, and the same question for methods with more stages, are in [our paper](/publications/liu2024stability).

[^1]: Methods with more stages than their order, such as RK45 in `solve_ivp` of SciPy, have other limits. Solvers with a step size control notice this by themselves and reject steps that are too large, which looks like a solver that is strangely slow.
