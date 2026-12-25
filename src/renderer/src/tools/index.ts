import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

// 도구 화면은 처음 열 때 불러온다. 파일 이름이 곧 도구 id다.
const files = import.meta.glob<{ default: ComponentType }>('./views/*.tsx')
export const VIEWS: Record<string, LazyExoticComponent<ComponentType>> = Object.fromEntries(
  Object.entries(files).map(([path, load]) => [path.replace(/^.*\/|\.tsx$/g, ''), lazy(load)]),
)
