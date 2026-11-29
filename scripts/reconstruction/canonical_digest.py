#!/usr/bin/env python3
"""SM189-CANONICAL-JSON-V1 digest reference compatible with ECMAScript JSON."""

import hashlib
import json
import sys
from pathlib import Path


def reject_constant(value):
    raise ValueError(f"Non-finite JSON number is not allowed: {value}")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON object key")
        result[key] = value
    return result


def parse_json(text):
    # JSON.parse stores every JSON number as an IEEE-754 binary64 Number.
    return json.loads(
        text,
        parse_int=float,
        parse_float=float,
        parse_constant=reject_constant,
        object_pairs_hook=unique_object,
    )


def quote_string(value):
    out = ['"']
    index = 0
    escapes = {"\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r"}
    while index < len(value):
        char = value[index]
        code = ord(char)
        if char == '"':
            out.append('\\"')
        elif char == "\\":
            out.append("\\\\")
        elif char in escapes:
            out.append(escapes[char])
        elif code < 0x20:
            out.append(f"\\u{code:04x}")
        elif 0xD800 <= code <= 0xDBFF:
            if index + 1 < len(value) and 0xDC00 <= ord(value[index + 1]) <= 0xDFFF:
                low = ord(value[index + 1])
                out.append(chr(0x10000 + ((code - 0xD800) << 10) + low - 0xDC00))
                index += 1
            else:
                out.append(f"\\u{code:04x}")
        elif 0xDC00 <= code <= 0xDFFF:
            out.append(f"\\u{code:04x}")
        else:
            out.append(char)
        index += 1
    out.append('"')
    return "".join(out)


def number_to_ecmascript(value):
    if value == 0:
        return "0"
    if not (float("-inf") < value < float("inf")):
        raise ValueError("Non-finite JSON number")

    # Python and modern ECMAScript runtimes use shortest round-trippable
    # binary64 digits; only their decimal layout thresholds differ.
    number_sign = "-" if value < 0 else ""
    raw = repr(abs(value)).lower()
    if "e" in raw:
        mantissa, exponent_text = raw.split("e", 1)
        exponent = int(exponent_text)
    else:
        mantissa, exponent = raw, 0
    whole, dot, fraction = mantissa.partition(".")
    digits = whole + fraction
    decimal_position = len(whole) + exponent
    leading = len(digits) - len(digits.lstrip("0"))
    digits = digits[leading:]
    decimal_position -= leading
    digits = digits.rstrip("0") or "0"

    if -6 < decimal_position <= 21:
        if decimal_position <= 0:
            return number_sign + "0." + ("0" * -decimal_position) + digits
        if decimal_position >= len(digits):
            return number_sign + digits + ("0" * (decimal_position - len(digits)))
        return number_sign + digits[:decimal_position] + "." + digits[decimal_position:]

    coefficient = digits[0] + ("." + digits[1:] if len(digits) > 1 else "")
    scientific_exponent = decimal_position - 1
    exponent_sign = "+" if scientific_exponent >= 0 else ""
    return f"{number_sign}{coefficient}e{exponent_sign}{scientific_exponent}"


def canonical_json(value):
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, float):
        return number_to_ecmascript(value)
    if isinstance(value, str):
        return quote_string(value)
    if isinstance(value, list):
        return "[" + ",".join(canonical_json(item) for item in value) + "]"
    if isinstance(value, dict):
        if not all(isinstance(key, str) for key in value):
            raise TypeError("JSON object keys must be strings")
        keys = sorted(value, key=lambda key: key.encode("utf-16-be", "surrogatepass"))
        return "{" + ",".join(quote_string(key) + ":" + canonical_json(value[key]) for key in keys) + "}"
    raise TypeError(f"Unsupported JSON value: {type(value).__name__}")


def digest_envelope(value):
    if not isinstance(value, dict) or "source" not in value or "content" not in value:
        raise ValueError("Digest input must contain source and content")
    canonical = canonical_json({"source": value["source"], "content": value["content"]})
    digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return {"canonical": canonical, "sha256": digest}


def main():
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")
    text = Path(sys.argv[1]).read_text(encoding="utf-8") if len(sys.argv) > 1 else sys.stdin.read()
    parsed = parse_json(text)
    if isinstance(parsed, dict) and isinstance(parsed.get("vectors"), list):
        results = []
        for vector in parsed["vectors"]:
            result = digest_envelope(vector)
            results.append({"id": vector.get("id"), **result})
        print(json.dumps(results, ensure_ascii=False, separators=(",", ":")))
    else:
        print(json.dumps(digest_envelope(parsed), ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except (OSError, OverflowError, UnicodeError, ValueError, TypeError, json.JSONDecodeError) as error:
        print(f"canonical digest failed: {error}", file=sys.stderr)
        raise SystemExit(2)
