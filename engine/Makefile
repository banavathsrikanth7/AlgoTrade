CXX := g++
CXXFLAGS := -std=c++20 -O2 -Wall -Wextra -Iinclude
BUILD_DIR := build

.PHONY: all test clean

all: $(BUILD_DIR)/algotrade_engine

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(BUILD_DIR)/algotrade_engine: src/main.cpp include/algotrade/*.hpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) src/main.cpp -o $@

$(BUILD_DIR)/test_engine: tests/test_engine.cpp include/algotrade/*.hpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) tests/test_engine.cpp -o $@

test: $(BUILD_DIR)/test_engine
	./$(BUILD_DIR)/test_engine

clean:
	rm -rf $(BUILD_DIR)
