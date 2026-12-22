/**
 * 通用 WAI-ARIA Tablist 键盘无障碍控制器（C1）：
 * - 绑定所有 [role="tablist"] 容器内的 [role="tab"] 按钮
 * - 自动维护 roving tabindex（当前选中 tab 为 0，其余为 -1）
 * - 支持 ArrowLeft / ArrowRight（循环切换）、Home / End、Enter / Space
 * - 焦点移动时同步触发激活（自动遵循按钮既有点击回调与 aria-selected 更新）
 */

function syncRovingTabindex(tablist: HTMLElement): void {
  const tabs = Array.from(tablist.querySelectorAll<HTMLElement>('[role="tab"]')).filter(
    (el) => !el.hidden && !el.hasAttribute('disabled'),
  );
  if (tabs.length === 0) return;
  let activeIdx = tabs.findIndex(
    (tab) => tab.getAttribute('aria-selected') === 'true' || tab.classList.contains('active'),
  );
  if (activeIdx < 0) activeIdx = 0;
  tabs.forEach((tab, idx) => {
    tab.setAttribute('tabindex', idx === activeIdx ? '0' : '-1');
  });
}

export function initA11yTablists(root: ParentNode = document): void {
  const tablists = root.querySelectorAll<HTMLElement>('[role="tablist"]');
  for (const tablist of tablists) {
    if (tablist.dataset.a11yTabBound === '1') continue;
    tablist.dataset.a11yTabBound = '1';
    syncRovingTabindex(tablist);

    tablist.addEventListener('click', () => {
      queueMicrotask(() => syncRovingTabindex(tablist));
    });

    tablist.addEventListener('keydown', (e: KeyboardEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[role="tab"]');
      if (!target || !tablist.contains(target)) return;
      const tabs = Array.from(tablist.querySelectorAll<HTMLElement>('[role="tab"]')).filter(
        (el) => !el.hidden && !el.hasAttribute('disabled'),
      );
      if (tabs.length <= 1) return;
      const curIdx = tabs.indexOf(target);
      if (curIdx < 0) return;

      let nextIdx = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIdx = (curIdx + 1) % tabs.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = tabs.length - 1;
      } else {
        return;
      }

      e.preventDefault();
      const nextTab = tabs[nextIdx];
      nextTab.click();
      syncRovingTabindex(tablist);
      nextTab.focus();
    });
  }
}

initA11yTablists();
