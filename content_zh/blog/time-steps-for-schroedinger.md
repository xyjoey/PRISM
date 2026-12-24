---
title: 解薛定谔方程，时间步长最大能取多少？
description: 欧拉法和 RK2 取多小的步长都会发散，RK3 和 RK4 只在超过某个界限时才会。界限在哪里，看 $E_{\mathrm{max}}\Delta t/\hbar$ 这一个数就够了。
tags: [数值方法, 量子力学]
---

拿一个波包、一张网格，再加上第一门编程课上学的 Runge–Kutta 方法。开始的一段时间看起来一切正常，然后满屏都是 `nan`。每年习题课上都有学生自己撞见这件事，所以我在这里写清楚它为什么发生，以及时间步长该怎么选。

## 每个能量只看一个数

含时薛定谔方程是线性的：

$$
i\hbar\,\frac{\partial \psi}{\partial t} = H\psi .
$$

在 $H$ 的本征基里，每个分量各走各的，只有相位在转：$\dot\psi = -\frac{iE}{\hbar}\psi$。阶数 $p \le 4$、级数也是 $p$ 的显式 Runge–Kutta 方法，每走一步，就给这个分量乘上指数级数的前几项：

$$
R(y) = \sum_{k=0}^{p} \frac{(-iy)^k}{k!}, \qquad y = \frac{E\,\Delta t}{\hbar}.
$$

精确的因子 $e^{-iy}$ 模长为 1。只要网格上有一个能量使 $|R(y)| > 1$，对应的分量就会指数增长，哪怕它一开始只是 $10^{-16}$ 大小的舍入误差。

## 四种方法，四个答案

放大因子的平方很短，可以直接写出来：

表 1：每一步的放大因子，以及它不超过 1 的条件。

| 方法 | $\lvert R(y)\rvert^2$ | 稳定条件 |
|:--|:--|:--|
| 欧拉法 | $1 + y^2$ | 从不稳定 |
| RK2 | $1 + \frac{y^4}{4}$ | 从不稳定 |
| RK3 | $1 - \frac{y^4}{12} + \frac{y^6}{36}$ | $\lvert y\rvert \le \sqrt{3} \approx 1.73$ |
| RK4 | $1 - \frac{y^6}{72} + \frac{y^8}{576}$ | $\lvert y\rvert \le 2\sqrt{2} \approx 2.83$ |

欧拉法和 RK2 根本没有稳定的步长，步长取小一点，只是坏得慢一点。

> [!PROOF]- 为什么 RK2 从不稳定
> $p = 2$ 时，$R(y) = 1 - iy - \frac{y^2}{2}$，所以
>
> $$
> |R(y)|^2 = \Bigl(1 - \frac{y^2}{2}\Bigr)^2 + y^2 = 1 + \frac{y^4}{4} > 1, \qquad y \ne 0.
> $$

![放大因子随 E Δt/ħ 的变化：RK2 的曲线一开始就往上走，RK3 和 RK4 分别在根号 3 和 2 倍根号 2 处越过 1，Crank–Nicolson 始终等于 1。](/blog/amplification-factors.webp "每一步的放大因子。曲线高于虚线时，对应的分量会增长。")

## 从能量到网格

起作用的是**网格**能容纳的最大能量，不管波包里有没有它。二阶导数用常见的三点公式时，一维自由粒子的能量是

$$
E_k = \frac{\hbar^2}{m\,\Delta x^2}\bigl(1 - \cos k\Delta x\bigr) \le \frac{2\hbar^2}{m\,\Delta x^2},
$$

所以 RK4 的稳定条件是

$$
\Delta t \le \frac{2\sqrt{2}\,\hbar}{E_{\mathrm{max}}} = \sqrt{2}\,\frac{m\,\Delta x^2}{\hbar}.
$$

网格间距减半，时间步长就要缩到四分之一。加上势能，$E_{\mathrm{max}}$ 最多再增加势能的最大值。在 $d$ 维空间里，动能部分是一维的 $d$ 倍。

> [!TIP] 免费的两倍
> 起作用的只是 $|E|$，而给 $H$ 加一个常数只会改变整体相位。先减去 $E_{\mathrm{max}}/2$，能量就落在 $-E_{\mathrm{max}}/2$ 和 $E_{\mathrm{max}}/2$ 之间，稳定步长的上限随之翻倍。

## 自己试试

下面的程序只需要 NumPy，单位取 $\hbar = m = 1$。

```python title="stability.py"
import numpy as np

n, dx = 400, 0.1
x = (np.arange(n) - n / 2) * dx
e_max = 2 / dx**2

def hamiltonian(psi):
    """环上的动能，用三点公式"""
    return -(np.roll(psi, 1) - 2 * psi + np.roll(psi, -1)) / (2 * dx**2)

def step(psi, dt, order):
    """一步 Runge–Kutta，也就是泰勒级数的前几项"""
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

走完 2000 步，模长的平方应该还是 1：

表 2：2000 步之后模长的平方。

| $E_{\mathrm{max}}\Delta t/\hbar$ | RK2 | RK3 | RK4 |
|--:|--:|--:|--:|
| 1.0 | $10^{160}$ | 0.999986 | 1.000000 |
| 1.7 | 溢出 | 0.999884 | 1.000000 |
| 1.8 | 溢出 | $10^{25}$ | 1.000000 |
| 2.8 | 溢出 | 溢出 | 0.999999 |
| 2.9 | 溢出 | 溢出 | $10^{271}$ |

界限和公式说的一样分明：RK3 在 1.7 和 1.8 之间失效，RK4 在 2.8 和 2.9 之间失效。

## 稳定不等于准确

没有超过界限时，RK4 会损失一点点模长：每一步，每个分量大约损失 $y^6/72$。总时间不变，步长减半，损失就只剩三十二分之一。请一直留意波包的模长，它是对程序的免费检验。但不要每走一步就把 $\psi$ 重新归一化，那样只是把问题藏起来，错误的相位还是错的。

如果嫌这个界限太紧，可以换一种没有界限的方法。**Crank–Nicolson** 每一步要解一个线性方程组，它的放大因子是

$$
R(y) = \frac{1 - iy/2}{1 + iy/2}, \qquad |R(y)| = 1 \text{ 对所有 } y \text{ 成立}.
$$

步长取多大，模长都守恒。不过每一步的相位大约差 $y^3/12$，所以高能分量仍然需要小步长。分裂步傅里叶方法同样保持模长不变。

## 小结

1. 解薛定谔方程，不要用欧拉法和 RK2。
2. $E_{\mathrm{max}}$ 要按网格算，不是按波包算。
3. 用 RK4 时，让 $\Delta t$ 小于 $2.8\,\hbar/E_{\mathrm{max}}$。[^1]
4. 把模长随时间的变化画出来。

证明，以及级数更多的方法，见[我们的论文](/publications/liu2024stability)。

[^1]: 级数多于阶数的方法界限不同，例如 SciPy 里 `solve_ivp` 用的 RK45。会自动控制步长的求解器自己能发现问题，并退回过大的步子，看起来就是程序莫名其妙地慢。
