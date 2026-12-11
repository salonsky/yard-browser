package com.yardbrowser.android

import java.text.DecimalFormat
import kotlin.math.pow

/**
 * Instant sums typed in Yard Search: "15% of 4500", "4,500 x 1.125",
 * "(250 + 90) / 4", "2^10". Returns null for anything that isn't a sum.
 */
object Calc {
    private val ALLOWED = Regex("^[0-9.+\\-*/^()% ]+$")

    fun evaluate(input: String): Double? {
        var s = input.trim().lowercase()
        if (s.isEmpty() || s.length > 120) return null
        s = s.replace(Regex("(?<=\\d),(?=\\d{3})"), "")
            .replace('×', '*').replace('÷', '/').replace('−', '-')
            .replace(Regex("(?<=[\\d)\\s])x(?=[\\s\\d(])"), "*")
            .replace(Regex("(\\d+(?:\\.\\d+)?)\\s*%\\s*of\\s*"), "($1/100)*")
            .replace("=", "").trim()
        if (!ALLOWED.matches(s)) return null
        // Dates and phone numbers (2026-12-10, 868-555-1234) aren't sums.
        if (Regex("^[0-9]+(-[0-9]+)+$").matches(s)) return null
        // A bare number isn't a sum.
        if (!Regex("\\d\\s*[-+*/^%]|\\)\\s*[-+*/^]|[*/^]").containsMatchIn(s)) return null
        return runCatching { Parser(s).parse() }.getOrNull()?.takeIf { it.isFinite() }
    }

    fun format(v: Double): String {
        if (v == Math.rint(v) && kotlin.math.abs(v) < 1e15) return DecimalFormat("#,##0").format(v)
        return DecimalFormat("#,##0.######").format(v)
    }

    private class Parser(val s: String) {
        var i = 0
        fun parse(): Double { val v = expr(); skip(); require(i == s.length); return v }
        fun skip() { while (i < s.length && s[i] == ' ') i++ }
        fun expr(): Double {
            var v = term()
            while (true) {
                skip()
                when {
                    eat('+') -> v += term()
                    eat('-') -> v -= term()
                    else -> return v
                }
            }
        }
        fun term(): Double {
            var v = power()
            while (true) {
                skip()
                when {
                    eat('*') -> v *= power()
                    eat('/') -> { val d = power(); require(d != 0.0); v /= d }
                    else -> return v
                }
            }
        }
        fun power(): Double {
            val b = unary()
            skip()
            return if (eat('^')) b.pow(power()) else b
        }
        fun unary(): Double { skip(); return if (eat('-')) -unary() else if (eat('+')) unary() else postfix() }
        fun postfix(): Double {
            var v = atom()
            skip()
            while (eat('%')) { v /= 100; skip() }
            return v
        }
        fun atom(): Double {
            skip()
            if (eat('(')) { val v = expr(); skip(); require(eat(')')); return v }
            val start = i
            while (i < s.length && (s[i].isDigit() || s[i] == '.')) i++
            require(i > start)
            return s.substring(start, i).toDouble()
        }
        fun eat(c: Char): Boolean { if (i < s.length && s[i] == c) { i++; return true }; return false }
    }
}
