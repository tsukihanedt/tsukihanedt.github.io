# 连续场景导演层

`site/scene-director.mjs` 是可在浏览器或服务端调用的纯规划函数，不负责渲染、碰撞检测或实际移动。没有随机数、计时器或隐式世界状态；同一状态、观察和事件产生相同结果。可序列化返回的 state，交由调用方保存。它不是已经接通全房间行走、手部 IK 或后台常驻服务的声明。

## 交互设计

- 书桌：走到桌前 → 坐下（需座位与路径验证）→ 打开日记 → 写一段 → 合上。下一步依据实际坐姿、书本状态和事件确认，不直接跳到写字。
- 窗边：从当前位置沿安全路线接近 → 观察窗外 → 转身离开；需要时先收起手里的物件。
- 床边：走近 → 坐到床沿 → 躺下。用户打断时先完成安全停顿或支撑转换，再允许下一动作。
- 花盆：取水壶 → 到花盆旁 → 倾壶 → 放回；物品占手和土壤状态应由执行器维护。反复点击不重复执行同一意图。
- 这些是组合动作设计示例，不代表现有页面已经具备所有动作、路径或物理绑定。

## 接入约定

`decideSceneAction(state, observation, event)` 返回 `{state, command, notices}`。初始状态由 `initialDirectorState()` 创建。每次世界事件或安全性变化后调用一次。观察包含位置区域、带方向和安全标志的路线、物体的接近区域/状态/动作条件，以及可选需求列表。例如：

```js
const world = {
  position: 'bed',
  routes: [{id:'bed-desk', from:'bed', to:'desk', safe:true}],
  objects: {journal: {
    approach:'desk', state:{open:false},
    actions:{open:{requires:{open:false}, ensures:{open:true}}}
  }},
  needs: [{id:'journal-round-1', priority:1, objectId:'journal', action:'open'}]
};
const result = decideSceneAction(initialDirectorState(), world, {type:'tick'});
// result.command: {id:'cmd-1', type:'move', routeId:'bed-desk', from:'bed', to:'desk'}
```

执行器只执行一次新命令，持续更新真实观察，并在动作完成后送 `{type:'completed', commandId, ok:true}`。移动必须观察到目标位置，交互必须满足 `ensures`；否则请求安全停下。没有安全路线时报告不可达，不改变坐标。使用 `motionSafe:false` 或撤销路线可触发停下；实际运动、碰撞和制动由执行器负责。

用户请求通过 `{type:'enqueue', intents:[{id,objectId,action}]}` 排队，优先于自动需求；每次请求/需求使用唯一 ID，避免重复执行。需求按优先级再按 ID 排序，只有队列空闲时才选取。多段路径逐段确认；物体前置条件在执行前复查。

`interrupt` 默认清空等待队列并取消当前意图；`clear:false` 保留等待队列。规划层发出 `safe-stop`，执行器必须以 `{type:'completed',commandId,ok:true,safe:true}` 确认安全停下。随后 `resume` 才继续；停下失败进入 fault，恢复时先重新请求安全停下。旧命令迟到的完成事件不会恢复动作。操作意图被取消后需用新 ID 重新提交。

## 验证

在项目根目录运行 `node --test moon-editorial/site/tests/scene-director.test.mjs`。测试覆盖确定性、输入不变、多段路径、排队、需求优先级、不可达、迟到事件、打断、停止失败和效果验证。真实场景还需接入导航/动画/交互适配器并验证脚滑、穿模与手部接触。

## 服务端部署边界
`scene-director-worker.mjs` 是无状态 HTTP 适配器，可作为兼容 Fetch API 的 Worker 或服务端处理函数使用。POST /decide 接收 JSON 的 state、observation、event，返回规划结果。服务端不保存位置或执行动作，浏览器必须根据真实场景更新观察并验证运动安全。请求体限制 64 KiB，跨域仅允许书房域名。GitHub Pages 只托管静态文件，发布此源码不会自动启动服务；需要另行配置服务端托管和地址后才能接入。当前房间没有全房间行走、坐姿或手部接触执行器，不能把规划命令当作已完成的动画。
