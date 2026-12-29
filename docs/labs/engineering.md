# 工科 16 个实验

0.3.8 加的。图上的位置和读数都按下面的公式算，条件不够的题会停下来问，不拿默认值当答案。

| 实验 | 用的公式和假设 | 资料 |
| --- | --- | --- |
| 简支梁的反力、剪力和弯矩 | R_B·L = ΣF·x，R_A + R_B = ΣF。最多两个竖直的集中力，不算自重。 | [Engineering Statics 第 8 章](https://engineeringstatics.org/VM_diagrams.html) |
| 采样与混叠 | 第 n 个采样点在 n/f_s。两条波在采样点上相等就分不出来。 | [MIT RES.6-007 第 16 讲](https://ocw.mit.edu/courses/res-6-007-signals-and-systems-spring-2011/8708ec068ebdea2c4ee2f38fad39fb83_MITRES_6_007S11_lec16.pdf) |
| 理想低通滤波 | 低于截止频率增益为 1，高于为 0。刚好在截止点上，要题目给出增益才算得出。 | [MIT 6.02 第 12 章](https://ocw.mit.edu/courses/6-02-introduction-to-eecs-ii-digital-communication-systems-fall-2012/43ab3e7240ebab8bbdcde3a8601abdac_MIT6_02F12_chap12.pdf) |
| 三相电压与相序 | 三相正峰依次隔 T/3。幅值是峰值，不是有效值。 | [MIT 6.061 第 3 章](https://ocw.mit.edu/courses/6-061-introduction-to-electric-power-systems-spring-2011/6_061_s11_textbook.pdf) |
| 相序与旋转磁场 | 三相分量相加，合成磁场大小不变。转速 60f/p，换两相就反转。 | [Iowa State EE 303](https://wzy.ece.iastate.edu/Courses/EE303/7_Electric_Machines.pdf) |
| 三相中性线电流 | 基波按矢量相加，三次谐波每相同相，直接加 3 倍，两部分平方和开根。 | [Grady，电力系统谐波](https://web.ecs.baylor.edu/faculty/grady/understanding_power_system_harmonics_grady_april_2012.pdf) |
| 区域有功平衡 | 发电 = 负荷 + 损耗 + 净送出。联络线没给方向时，两个方向都要看。 | [美国能源信息署，电网数据说明](https://www.eia.gov/electricity/930-content/about.html) |
| 功角与有功功率 | P = EV·sinδ / X，标幺值乘共同基准得到 MW。只看纯电抗。 | [Glover 等，式 11.2.1](https://web.ecs.baylor.edu/faculty/lee/ELC4340/Lecture%20note/Chapter%2011_GSO%206th%20Edition.pdf#page=28) |
| 负荷突变与电网频率 | 突变那一刻频率不跳，斜率是 −f₀·ΔP / (2H·S)。只画最开始的切线，不推最低频率。 | [Grady，由频率跌落估惯性](https://web.ecs.baylor.edu/faculty/grady/_36_EE394J_2_Spring11_Inertia_Calculation.pdf) |
| 矩形草图的平移自由度 | 长宽锁定以后，还差位置：两个方向、一个方向、完全固定。 | Onshape 帮助，尺寸和约束 |
| 孔位与基准边 | 孔心 = 板宽 − 右距，或等于左距。改板宽时只有前一种会动。 | Onshape 帮助，尺寸 |
| 固定切深与贯穿全部 | 固定切深切掉 min(切深, 板厚)，贯穿全部跟着板厚走。 | Onshape 帮助，拉伸切除 |
| GPIO 与 LED 接线 | 推挽输出，写 1 接 VDD，写 0 接地。支路两端电位不同才有电流。只判断亮灭，不算亮度。 | ST RM0091 8.3.10 |
| 定时器与 PWM | 从 0 数到上限，一轮是上限 + 1 拍，计数小于比较值时为高。只管边沿对齐。 | ST RM0091、RM0365，PWM 模式 1 |
| 中断请求与响应 | 请求先挂起，到指令结束且没屏蔽时响应，下一拍开始处理。进出开销当 0。 | Microchip AVR CPU 12.7.1 |
| TCP 流量控制与拥塞控制 | 能新发的 = min(rwnd, cwnd) − 在途，不够 0 按 0，再按整段取整。 | [RFC 5681](https://www.rfc-editor.org/rfc/rfc5681#section-2)、[RFC 9293](https://www.rfc-editor.org/rfc/rfc9293#section-3.8.6.1) |
