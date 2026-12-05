#pragma once

#include <cctype>
#include <cmath>
#include <iomanip>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <variant>
#include <vector>

namespace algotrade {

class JsonValue {
public:
    using Object = std::map<std::string, JsonValue>;
    using Array = std::vector<JsonValue>;
    using Variant = std::variant<std::nullptr_t, bool, double, std::string, Array, Object>;

    JsonValue() : data_(nullptr) {}
    JsonValue(std::nullptr_t) : data_(nullptr) {}
    JsonValue(bool b) : data_(b) {}
    JsonValue(int i) : data_(static_cast<double>(i)) {}
    JsonValue(long l) : data_(static_cast<double>(l)) {}
    JsonValue(size_t s) : data_(static_cast<double>(s)) {}
    JsonValue(double d) : data_(std::isfinite(d) ? d : 0.0) {}
    JsonValue(const char* s) : data_(std::string(s)) {}
    JsonValue(std::string s) : data_(std::move(s)) {}
    JsonValue(Array a) : data_(std::move(a)) {}
    JsonValue(Object o) : data_(std::move(o)) {}

    bool isNull() const { return std::holds_alternative<std::nullptr_t>(data_); }
    bool isBool() const { return std::holds_alternative<bool>(data_); }
    bool isNumber() const { return std::holds_alternative<double>(data_); }
    bool isString() const { return std::holds_alternative<std::string>(data_); }
    bool isArray() const { return std::holds_alternative<Array>(data_); }
    bool isObject() const { return std::holds_alternative<Object>(data_); }

    bool asBool(bool fallback = false) const {
        return isBool() ? std::get<bool>(data_) : fallback;
    }
    double asDouble(double fallback = 0.0) const {
        return isNumber() ? std::get<double>(data_) : fallback;
    }
    int asInt(int fallback = 0) const {
        return isNumber() ? static_cast<int>(std::get<double>(data_)) : fallback;
    }
    const std::string& asString() const {
        static const std::string empty;
        return isString() ? std::get<std::string>(data_) : empty;
    }
    const Array& asArray() const {
        static const Array empty;
        return isArray() ? std::get<Array>(data_) : empty;
    }
    const Object& asObject() const {
        static const Object empty;
        return isObject() ? std::get<Object>(data_) : empty;
    }

    bool hasKey(const std::string& key) const {
        if (!isObject()) return false;
        const auto& obj = std::get<Object>(data_);
        return obj.find(key) != obj.end();
    }

    const JsonValue& at(const std::string& key) const {
        static const JsonValue nullVal;
        if (!isObject()) return nullVal;
        const auto& obj = std::get<Object>(data_);
        auto it = obj.find(key);
        return it != obj.end() ? it->second : nullVal;
    }

    static std::string escapeString(const std::string& s) {
        std::ostringstream oss;
        oss << '"';
        for (unsigned char c : s) {
            switch (c) {
                case '"': oss << "\\\""; break;
                case '\\': oss << "\\\\"; break;
                case '\b': oss << "\\b"; break;
                case '\f': oss << "\\f"; break;
                case '\n': oss << "\\n"; break;
                case '\r': oss << "\\r"; break;
                case '\t': oss << "\\t"; break;
                default:
                    if (c < 0x20) {
                        oss << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(c) << std::dec;
                    } else {
                        oss << static_cast<char>(c);
                    }
            }
        }
        oss << '"';
        return oss.str();
    }

    std::string dump() const {
        if (isNull()) return "null";
        if (isBool()) return std::get<bool>(data_) ? "true" : "false";
        if (isNumber()) {
            double v = std::get<double>(data_);
            if (!std::isfinite(v)) return "0";
            std::ostringstream oss;
            if (std::floor(v) == v && std::abs(v) < 1e14) {
                oss << static_cast<long long>(v);
            } else {
                oss << std::setprecision(10) << v;
            }
            return oss.str();
        }
        if (isString()) return escapeString(std::get<std::string>(data_));
        if (isArray()) {
            std::ostringstream oss;
            oss << '[';
            const auto& arr = std::get<Array>(data_);
            for (size_t i = 0; i < arr.size(); ++i) {
                if (i > 0) oss << ',';
                oss << arr[i].dump();
            }
            oss << ']';
            return oss.str();
        }
        std::ostringstream oss;
        oss << '{';
        const auto& obj = std::get<Object>(data_);
        bool first = true;
        for (const auto& [k, v] : obj) {
            if (!first) oss << ',';
            first = false;
            oss << escapeString(k) << ':' << v.dump();
        }
        oss << '}';
        return oss.str();
    }

    static JsonValue parse(const std::string& input) {
        size_t pos = 0;
        JsonValue val = parseValue(input, pos);
        skipWs(input, pos);
        if (pos != input.size()) {
            throw std::runtime_error("Trailing characters in JSON input");
        }
        return val;
    }

private:
    Variant data_;

    static void skipWs(const std::string& s, size_t& pos) {
        while (pos < s.size() && std::isspace(static_cast<unsigned char>(s[pos]))) {
            ++pos;
        }
    }

    static JsonValue parseValue(const std::string& s, size_t& pos) {
        skipWs(s, pos);
        if (pos >= s.size()) throw std::runtime_error("Unexpected end of JSON");
        char c = s[pos];
        if (c == 'n') return parseLiteral(s, pos, "null", JsonValue(nullptr));
        if (c == 't') return parseLiteral(s, pos, "true", JsonValue(true));
        if (c == 'f') return parseLiteral(s, pos, "false", JsonValue(false));
        if (c == '"') return JsonValue(parseString(s, pos));
        if (c == '[') return parseArray(s, pos);
        if (c == '{') return parseObject(s, pos);
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) return parseNumber(s, pos);
        throw std::runtime_error(std::string("Unexpected character in JSON: ") + c);
    }

    static JsonValue parseLiteral(const std::string& s, size_t& pos, const char* lit, JsonValue val) {
        size_t len = std::char_traits<char>::length(lit);
        if (s.compare(pos, len, lit) != 0) {
            throw std::runtime_error(std::string("Expected literal ") + lit);
        }
        pos += len;
        return val;
    }

    static std::string parseString(const std::string& s, size_t& pos) {
        if (s[pos] != '"') throw std::runtime_error("Expected '\"'");
        ++pos;
        std::string out;
        while (pos < s.size()) {
            char c = s[pos++];
            if (c == '"') return out;
            if (c == '\\') {
                if (pos >= s.size()) throw std::runtime_error("Unterminated escape");
                char esc = s[pos++];
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    default: out.push_back(esc); break;
                }
            } else {
                out.push_back(c);
            }
        }
        throw std::runtime_error("Unterminated string");
    }

    static JsonValue parseNumber(const std::string& s, size_t& pos) {
        size_t start = pos;
        if (s[pos] == '-') ++pos;
        while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) ++pos;
        if (pos < s.size() && s[pos] == '.') {
            ++pos;
            while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) ++pos;
        }
        if (pos < s.size() && (s[pos] == 'e' || s[pos] == 'E')) {
            ++pos;
            if (pos < s.size() && (s[pos] == '+' || s[pos] == '-')) ++pos;
            while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) ++pos;
        }
        return JsonValue(std::stod(s.substr(start, pos - start)));
    }

    static JsonValue parseArray(const std::string& s, size_t& pos) {
        ++pos; // '['
        Array arr;
        skipWs(s, pos);
        if (pos < s.size() && s[pos] == ']') {
            ++pos;
            return JsonValue(std::move(arr));
        }
        while (pos < s.size()) {
            arr.push_back(parseValue(s, pos));
            skipWs(s, pos);
            if (pos < s.size() && s[pos] == ',') {
                ++pos;
                continue;
            }
            if (pos < s.size() && s[pos] == ']') {
                ++pos;
                return JsonValue(std::move(arr));
            }
            throw std::runtime_error("Expected ',' or ']' in array");
        }
        throw std::runtime_error("Unterminated array");
    }

    static JsonValue parseObject(const std::string& s, size_t& pos) {
        ++pos; // '{'
        Object obj;
        skipWs(s, pos);
        if (pos < s.size() && s[pos] == '}') {
            ++pos;
            return JsonValue(std::move(obj));
        }
        while (pos < s.size()) {
            skipWs(s, pos);
            std::string key = parseString(s, pos);
            skipWs(s, pos);
            if (pos >= s.size() || s[pos] != ':') throw std::runtime_error("Expected ':' in object");
            ++pos;
            obj[key] = parseValue(s, pos);
            skipWs(s, pos);
            if (pos < s.size() && s[pos] == ',') {
                ++pos;
                continue;
            }
            if (pos < s.size() && s[pos] == '}') {
                ++pos;
                return JsonValue(std::move(obj));
            }
            throw std::runtime_error("Expected ',' or '}' in object");
        }
        throw std::runtime_error("Unterminated object");
    }
};

} // namespace algotrade
