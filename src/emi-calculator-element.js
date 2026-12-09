import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.js';

/**
 * <emi-calculator amount="2500000" rate="8.5" tenure="20" unit="years" currency="INR">
 *
 * A thin custom-element shell around the React app, so it drops into any page.
 * Attributes only set the starting values; the user drives it from there.
 * Changing an attribute afterwards re-seeds the calculator.
 */
class EmiCalculator extends HTMLElement {
  static get observedAttributes() {
    return ['amount', 'rate', 'tenure', 'unit', 'currency'];
  }

  connectedCallback() {
    if (!this._root) this._root = ReactDOM.createRoot(this);
    this._render();
  }

  attributeChangedCallback() {
    if (this._root) this._render();
  }

  disconnectedCallback() {
    const root = this._root;
    this._root = null;
    // Unmounting inside a lifecycle callback makes React complain, so wait a tick.
    setTimeout(() => root && root.unmount(), 0);
  }

  _initial() {
    const num = (name) => {
      const v = parseFloat(this.getAttribute(name));
      return Number.isFinite(v) ? v : undefined;
    };
    return {
      amount: num('amount'),
      rate: num('rate'),
      tenure: num('tenure'),
      unit: this.getAttribute('unit') || undefined,
      currency: this.getAttribute('currency') || undefined,
    };
  }

  _render() {
    const initial = this._initial();
    // The key remounts the app when an attribute changes, which re-seeds its state.
    this._root.render(React.createElement(App, { key: JSON.stringify(initial), host: this, initial }));
  }
}

if (!customElements.get('emi-calculator')) customElements.define('emi-calculator', EmiCalculator);

export default EmiCalculator;
