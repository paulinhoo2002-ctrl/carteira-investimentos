'use strict';
// SM189 — Hermes Master V2 — Teclado financeiro personalizado (candidata experimental isolada).
// Módulo puro sem dependências, sem efeitos colaterais, sem dados reais.

const VARIANT = {
  MONEY: 'MONEY',
  DECIMAL: 'DECIMAL',
  QUANTITY: 'QUANTITY',
  PERCENTAGE: 'PERCENTAGE',
};

// Formata número com separador de milhar (ponto) e decimal (vírgula), casas fixas.
function formatFixed(value, decimals) {
  const abs = Math.abs(value);
  const fixed = abs.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const intWithSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = value < 0 ? '-' : '';
  return `${sign}${intWithSep},${decPart}`;
}

function formatIntPart(value) {
  const abs = Math.abs(Math.trunc(value));
  const intWithSep = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return value < 0 ? `-${intWithSep}` : intWithSep;
}

// Converte string de exibição (pt-BR) para número, preservando vazio como null.
function parseDisplay(str) {
  if (str === null || str === undefined) return null;
  const s = String(str).trim();
  if (s === '') return null;
  let cleaned = s.replace(/R\$|\s/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function create({ variant = VARIANT.MONEY, initialValue = '' } = {}) {
  let buffer = ''; // dígitos pressionados, sem formatação
  let hasDecimal = false;
  let decimalDigits = '';
  const initialRaw = parseDisplay(initialValue);

  // Estado inicial carregado do valor existente (edição).
  if (initialRaw !== null) {
    if (variant === VARIANT.MONEY) {
      // MONEY armazena centavos inteiros para evitar ponto flutuante na exibição.
      buffer = String(Math.round(initialRaw * 100));
    } else if (variant === VARIANT.DECIMAL) {
      const parts = String(initialRaw).split('.');
      buffer = parts[0];
      hasDecimal = parts.length > 1;
      decimalDigits = parts[1] || '';
    } else if (variant === VARIANT.QUANTITY) {
      const parts = String(initialRaw).split('.');
      buffer = parts[0];
      hasDecimal = parts.length > 1;
      decimalDigits = parts[1] || '';
    } else if (variant === VARIANT.PERCENTAGE) {
      buffer = String(Math.round(initialRaw));
    }
  }

  function pressDigit(digit) {
    if (digit < '0' || digit > '9') return;
    if (variant === VARIANT.MONEY) {
      buffer += digit;
    } else if (variant === VARIANT.DECIMAL || variant === VARIANT.QUANTITY) {
      if (hasDecimal) {
        decimalDigits += digit;
      } else {
        buffer += digit;
      }
    } else if (variant === VARIANT.PERCENTAGE) {
      buffer += digit;
    }
  }

  function pressDecimalSeparator() {
    if (variant === VARIANT.MONEY || variant === VARIANT.PERCENTAGE) return;
    if (hasDecimal) return;
    hasDecimal = true;
    decimalDigits = '';
  }

  function backspace() {
    if (variant === VARIANT.MONEY) {
      buffer = buffer.slice(0, -1);
    } else if (variant === VARIANT.DECIMAL || variant === VARIANT.QUANTITY) {
      if (hasDecimal && decimalDigits.length > 0) {
        decimalDigits = decimalDigits.slice(0, -1);
      } else if (buffer.length > 0) {
        buffer = buffer.slice(0, -1);
      }
    } else if (variant === VARIANT.PERCENTAGE) {
      buffer = buffer.slice(0, -1);
    }
  }

  function clear() {
    buffer = '';
    hasDecimal = false;
    decimalDigits = '';
  }

  function confirm() {
    return formatted();
  }

  function cancel() {
    // Restaura o valor inicial (edição) ou vazio se não houvesse.
    if (initialRaw !== null) {
      if (variant === VARIANT.MONEY) {
        buffer = String(Math.round(initialRaw * 100));
      } else if (variant === VARIANT.DECIMAL || variant === VARIANT.QUANTITY) {
        const parts = String(initialRaw).split('.');
        buffer = parts[0];
        hasDecimal = parts.length > 1;
        decimalDigits = parts[1] || '';
      } else if (variant === VARIANT.PERCENTAGE) {
        buffer = String(Math.round(initialRaw));
      }
    } else {
      clear();
    }
    return formatted();
  }

  function reopen() {
    // Mantém o valor atual (não reseta). Útil ao reabrir editor após confirmar.
    return formatted();
  }

  function onKey(key) {
    if (key.length === 1 && key >= '0' && key <= '9') {
      pressDigit(key);
    } else if (key === 'Backspace') {
      backspace();
    } else if (key === 'Escape') {
      cancel();
    } else if (key === 'Enter') {
      confirm();
    }
  }

  function isEmpty() {
    // Vazio significa nenhum dígito pressionado e nenhum valor inicial.
    if (variant === VARIANT.MONEY || variant === VARIANT.PERCENTAGE) {
      return buffer === '' && initialRaw === null;
    }
    return buffer === '' && !hasDecimal && decimalDigits === '' && initialRaw === null;
  }

  function rawValue() {
    if (isEmpty()) return null;
    if (variant === VARIANT.MONEY) {
      return Number(buffer) / 100;
    }
    if (variant === VARIANT.DECIMAL || variant === VARIANT.QUANTITY) {
      const s = hasDecimal ? `${buffer}.${decimalDigits}` : buffer;
      const n = Number(s);
      return isNaN(n) ? null : n;
    }
    if (variant === VARIANT.PERCENTAGE) {
      return Number(buffer);
    }
    return null;
  }

  function formatted() {
    if (isEmpty()) return '';
    if (variant === VARIANT.MONEY) {
      return `R$${formatFixed(rawValue(), 2)}`;
    }
    if (variant === VARIANT.DECIMAL) {
      const v = rawValue();
      return hasDecimal || decimalDigits.length > 0 ? formatFixed(v, 2) : formatIntPart(v);
    }
    if (variant === VARIANT.QUANTITY) {
      const v = rawValue();
      return hasDecimal || decimalDigits.length > 0 ? formatFixed(v, 4) : formatIntPart(v);
    }
    if (variant === VARIANT.PERCENTAGE) {
      return `${rawValue()}%`;
    }
    return '';
  }

  return {
    variant,
    pressDigit,
    pressDecimalSeparator,
    backspace,
    clear,
    confirm,
    cancel,
    reopen,
    onKey,
    isEmpty,
    rawValue,
    formatted,
    ariaLabel: `Teclado financeiro ${variant.toLowerCase()}`,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { create, VARIANT };
}
if (typeof window !== 'undefined') {
  window.FinancialKeyboard = { create, VARIANT };
}
