import { createContext, useContext } from 'react'

export const SidebarContext = createContext({
  collapsed: false,
  setCollapsed: () => {},
  toggle: () => {},
})

export function useAnimatedSidebar() {
  return useContext(SidebarContext)
}
