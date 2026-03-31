/**
 * Virtual Scroll Engine
 */
export class VirtualScroller {
  /**
   * @param {HTMLElement} container - The scrollable container
   * @param {Function} rowRenderer - (item, index, top) => HTMLElement
   * @param {number} rowHeight - Fixed row height in px
   */
  constructor(container, rowRenderer, rowHeight = 28) {
    this.container = container;
    this.rowRenderer = rowRenderer;
    this.rowHeight = rowHeight;
    this.items = [];
    
    // Internal elements
    this.contentLayer = document.createElement('div');
    this.contentLayer.className = 'tree-content-layer';
    this.container.appendChild(this.contentLayer);
    
    // State
    this.scrollTop = 0;
    this.viewportHeight = 0;
    this.startIndex = 0;
    this.endIndex = 0;
    
    // Bindings
    this.onScroll = this.onScroll.bind(this);
    this.onResize = this.onResize.bind(this);
    
    // Setup listeners
    this.container.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.onResize);
    
    // Initial size
    this.onResize();
  }
  
  setItems(items) {
    this.items = items;
    this.contentLayer.style.height = `${items.length * this.rowHeight}px`;
    this.render();
  }
  
  onScroll() {
    this.scrollTop = this.container.scrollTop;
    this.render();
  }
  
  onResize() {
    this.viewportHeight = this.container.clientHeight;
    this.render();
  }
  
  render() {
    if (!this.viewportHeight || this.items.length === 0) {
      this.contentLayer.innerHTML = '';
      return;
    }
    
    // Calculate visible range with buffer
    const buffer = 10; // Extra rows above/below
    
    const newStartIndex = Math.max(0, Math.floor(this.scrollTop / this.rowHeight) - buffer);
    const visibleRowCount = Math.ceil(this.viewportHeight / this.rowHeight);
    const newEndIndex = Math.min(this.items.length - 1, newStartIndex + visibleRowCount + buffer * 2);
    
    // Optimization: Only re-render if indices changed significantly
    if (this.startIndex === newStartIndex && this.endIndex === newEndIndex && this.contentLayer.children.length > 0) {
      return;
    }
    
    this.startIndex = newStartIndex;
    this.endIndex = newEndIndex;
    
    // We could use DOM pooling here, but clearing and re-appending string HTML 
    // is often fast enough for hundreds of rows. We'll use document fragment.
    const fragment = document.createDocumentFragment();
    
    for (let i = this.startIndex; i <= this.endIndex; i++) {
      const top = i * this.rowHeight;
      const el = this.rowRenderer(this.items[i], i, top);
      fragment.appendChild(el);
    }
    
    this.contentLayer.innerHTML = '';
    this.contentLayer.appendChild(fragment);
  }
  
  destroy() {
    this.container.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
  }
}
