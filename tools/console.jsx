import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ConfigProvider, Steps, Radio, Button } from 'antd';
import {
  ShoppingBag,
  Clapperboard,
  Workflow,
  Newspaper,
  ArrowRight,
  ChevronLeft,
  ClipboardCheck,
  PanelsTopLeft,
  SlidersHorizontal,
  ScanLine,
  FileChartColumn,
  Calculator,
  MonitorPlay,
  PackageOpen,
  Boxes,
  TriangleAlert,
  PackagePlus,
  Download,
  Upload,
  Cpu,
  NotebookPen,
  FileCheck2,
  Box,
  Check,
  Coffee,
  ShoppingBasket,
  LampDesk,
  WandSparkles,
  Package,
  Bot,
  Puzzle,
  Cable,
  PlayCircle,
  CircleCheck,
  SquareStack,
  ArrowUpRight,
} from 'lucide-react';

const csp = { nonce: document.querySelector('script[type=module]').nonce };
const theme = {
  token: {
    colorPrimary: '#5449df',
    colorText: '#192135',
    fontFamily: 'inherit',
    borderRadius: 8,
    fontSize: 14,
  },
};
function root(id) {
  const r = createRoot(document.getElementById(id));
  return (child) =>
    r.render(
      <ConfigProvider csp={csp} theme={theme} wave={{ disabled: true }}>
        {child}
      </ConfigProvider>,
    );
}
const categories = [
  ['shop', '电商补货', ShoppingBag],
  ['media', '自媒体运营', Newspaper],
  ['video', '视频剪辑', Clapperboard],
  ['flow', '业务流程', Workflow],
];
const stages = ['配置场景', '业务验证', '现场验收', '方案交付'];
const icons = {
  shop: ShoppingBag,
  media: Newspaper,
  video: Clapperboard,
  flow: Workflow,
  edit: NotebookPen,
  studio: PanelsTopLeft,
  lab: ScanLine,
  cost: Calculator,
  report: FileChartColumn,
  settings: SlidersHorizontal,
  display: MonitorPlay,
  download: Download,
  upload: Upload,
  cpu: Cpu,
  check: ClipboardCheck,
  delivery: PackageOpen,
  done: FileCheck2,
  ready: CircleCheck,
  tools: WandSparkles,
  box: Box,
  package: Package,
  plus: PackagePlus,
  warn: TriangleAlert,
  boxes: Boxes,
  role: Bot,
  skill: Puzzle,
  mcp: Cable,
  play: PlayCircle,
  stack: SquareStack,
  link: ArrowUpRight,
  'CUP-01': Coffee,
  'BAG-02': ShoppingBasket,
  'LAMP-04': LampDesk,
  'BOX-03': Package,
};
const cache = new Map();
const sprite = document.createElement('div'),
  renderer = createRoot(sprite);
export function decorate(container) {
  const all = container.querySelectorAll('[data-glyph]:empty');
  for (const el of all) {
    const Glyph = icons[el.dataset.glyph];
    if (!Glyph) continue;
    if (!cache.has(Glyph)) {
      flushSync(() => renderer.render(<Glyph aria-hidden="true" size={18} strokeWidth={1.8} />));
      cache.set(Glyph, sprite.firstChild.cloneNode(true));
    }
    el.append(cache.get(Glyph).cloneNode(true));
  }
}
export function controls(move, pick) {
  const steps = root('stageBar'),
    choices = root('shortcuts'),
    actions = root('navigation');
  let last;
  return function render(stage, kind, dirty) {
    const signature = [stage, kind, dirty].join();
    if (last === signature) return;
    last = signature;
    steps(
      <Steps
        current={stage}
        responsive={false}
        onChange={move}
        items={stages.map((title, i) => ({
          title: <span aria-current={stage === i ? 'step' : undefined}>{title}</span>,
        }))}
      />,
    );
    choices(
      <Radio.Group
        className="picker"
        name="scenario"
        value={kind}
        onChange={(e) => pick(e.target.value)}
      >
        {categories.map(([value, label, Icon]) => (
          <Radio.Button value={value} key={value}>
            <span className={'choice ' + value}>
              <Icon aria-hidden="true" size={19} />
              {label}
              {value === kind && <Check size={14} strokeWidth={2.5} />}
            </span>
          </Radio.Button>
        ))}
      </Radio.Group>,
    );
    actions(
      <>
        {stage > 0 && (
          <Button size="large" onClick={() => move(stage - 1)} icon={<ChevronLeft size={16} />}>
            上一步
          </Button>
        )}
        <Button size="large" type="primary" onClick={() => move(stage + 1)}>
          {
            [dirty ? '应用需求并验证' : '开始验证', '进入验收', '生成交付方案', '查看客户报告'][
              stage
            ]
          }
          <ArrowRight size={17} />
        </Button>
      </>,
    );
  };
}
export function solutionSteps(move) {
  const render = root('solutionBar');
  return (current) =>
    render(
      <Steps
        current={current}
        responsive={false}
        onChange={move}
        items={['明确需求', '组织任务', '验证算力', '客户方案'].map((title) => ({ title }))}
      />,
    );
}
