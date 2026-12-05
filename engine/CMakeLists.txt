cmake_minimum_required(VERSION 3.18)
project(algotrade_engine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

include_directories(${CMAKE_CURRENT_SOURCE_DIR}/include)

add_executable(algotrade_engine src/main.cpp)
target_compile_options(algotrade_engine PRIVATE -O2 -Wall -Wextra)

enable_testing()
add_executable(test_engine tests/test_engine.cpp)
target_compile_options(test_engine PRIVATE -O2 -Wall -Wextra)
add_test(NAME AlgoTradeEngineTests COMMAND test_engine)

# Optional pybind11 Python extension module when pybind11 is installed
find_package(pybind11 QUIET)
if(pybind11_FOUND)
    pybind11_add_module(algotrade_py bindings/pybind_wrapper.cpp)
    target_include_directories(algotrade_py PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/include)
    message(STATUS "pybind11 found: building algotrade_py native extension")
else()
    message(STATUS "pybind11 not found: using algotrade_engine subprocess JSON bridge")
endif()
