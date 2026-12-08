<p align="center">
  <img src=".github/previews/logo.svg" width="76" alt="">
</p>

<h1 align="center">Nexus UI Labs</h1>

<p align="center">
  Animated React components and icons that you copy into your project and own.<br>
  Tailwind CSS, Framer Motion and the shadcn CLI. MIT licensed.
</p>

<p align="center">
  <a href="https://www.nexus-ui.com/components"><b>Try them live</b></a> &nbsp;·&nbsp; <a href="COMPONENTS.md">83 components</a> &nbsp;·&nbsp; <a href="ICONS.md">75 icons</a> &nbsp;·&nbsp; <a href="#install">Install</a>
</p>

<p align="center">
  <a href="https://www.nexus-ui.com/components/floating-dock" title="Floating dock"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/floating-dock-dark.webp"><img alt="Floating dock" src=".github/previews/floating-dock.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/three-d-folder" title="3D folder"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/three-d-folder-dark.webp"><img alt="3D folder" src=".github/previews/three-d-folder.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/wheel-selector" title="Wheel selector"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/wheel-selector-dark.webp"><img alt="Wheel selector" src=".github/previews/wheel-selector.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/draggable-card-stack" title="Draggable card stack"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/draggable-card-stack-dark.webp"><img alt="Draggable card stack" src=".github/previews/draggable-card-stack.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/real-time-cursors" title="Real-time cursors"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/real-time-cursors-dark.webp"><img alt="Real-time cursors" src=".github/previews/real-time-cursors.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/compare" title="Before and after compare"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/compare-dark.webp"><img alt="Before and after compare" src=".github/previews/compare.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/capsule-toggles" title="Capsule toggles"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/capsule-toggles-dark.webp"><img alt="Capsule toggles" src=".github/previews/capsule-toggles.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/spectra-frame" title="Spectra frame gallery"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/spectra-frame-dark.webp"><img alt="Spectra frame gallery" src=".github/previews/spectra-frame.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/svg-noise-shader" title="SVG noise shader"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/svg-noise-shader-dark.webp"><img alt="SVG noise shader" src=".github/previews/svg-noise-shader.webp" width="49%"></picture></a>
  <a href="https://www.nexus-ui.com/components/line-chart" title="Line chart"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/line-chart-dark.webp"><img alt="Line chart" src=".github/previews/line-chart.webp" width="49%"></picture></a>
</p>

<p align="center">Click one to use it yourself, or see <a href="COMPONENTS.md">all 83 components</a>.</p>

## Install

You need a React project with [Tailwind CSS v4](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com/docs/installation) set up. Then add a component by name:

```bash
npx shadcn@latest add nexus-ui-labs/nexus-ui/three-d-folder
```

The code lands in your `components` folder, along with the packages it needs. Change anything you like.

```tsx
import { ThreeDFolder } from "@/components/three-d-folder";

export default function Page() {
  return <ThreeDFolder title="Holiday photos" />;
}
```

Not using the CLI? Copy the files from [`components`](components) and the helpers they import from [`lib`](lib).

## Icons

<p align="center"><a href="https://www.nexus-ui.com/icons"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/previews/icons-dark.webp"><img alt="All 75 icons playing in a wave" src=".github/previews/icons.webp" width="100%"></picture></a></p>

Each icon is one file that needs only React and Framer Motion. It plays when you point at it, or when you tell it to.

```bash
npx shadcn@latest add nexus-ui-labs/nexus-ui/icon-bell
```

```tsx
import { BellIcon } from "@/components/icons/bell";

<BellIcon size={24} accent="#ff3b30" />   // plays on hover
<BellIcon play={hasNewMail} />            // plays when you say so
```

[All icons](ICONS.md)

## Good to know

- **Light and dark.** Most components switch with the `dark` class, like shadcn/ui.
- **Reduced motion.** Every icon and most components calm down or hold still for people who ask their system for less motion.
- **Sound.** Some components make small interface sounds, synthesised in the browser. There are no audio files.

## What is not here

This repository is the open-source part of [Nexus UI](https://www.nexus-ui.com). The site also has a few more free components, and a paid [Pro plan](https://www.nexus-ui.com/pricing) with more components, icons, page blocks and full templates. Pro pays for the work on these.

## Contributing

Found a bug, or want something added? [Open an issue](https://github.com/nexus-ui-labs/nexus-ui/issues). See [CONTRIBUTING.md](CONTRIBUTING.md) before sending a pull request.

## Licence

[MIT](LICENSE), for the code in this repository. Use it in anything, including commercial work. The Nexus UI name and logo, and items that are only on the website, are not covered.

The sign-up form shows the logos of sign-in providers, which belong to their owners. The command palette demo loads pictures from Microsoft's [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT).
