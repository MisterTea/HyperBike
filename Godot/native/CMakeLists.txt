cmake_minimum_required(VERSION 3.24)
project(HyperBikeNativePhysics LANGUAGES CXX)

include(FetchContent)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
set(GODOTCPP_BUILD_PROFILE "${CMAKE_CURRENT_SOURCE_DIR}/build_profile.json" CACHE FILEPATH "")
FetchContent_Declare(godot_cpp
    GIT_REPOSITORY https://github.com/godotengine/godot-cpp.git
    GIT_TAG e83fd0904c13356ed1d4c3d09f8bb9132bdc6b77
)
FetchContent_MakeAvailable(godot_cpp)

set(BOX2D_BUILD_STATIC ON)
set(BOX2D_BUILD_SHARED OFF)
set(BOX2D_INSTALL OFF)
set(BOX2D_VERSION 2.1.0)
set(BOX2D_SOURCE "${CMAKE_CURRENT_SOURCE_DIR}/../../Box2D/Box2D")
add_subdirectory("${BOX2D_SOURCE}/Box2D" legacy_box2d EXCLUDE_FROM_ALL)

add_library(hyperbike_native_physics SHARED legacy_bike_world.cpp)
target_compile_features(hyperbike_native_physics PRIVATE cxx_std_17)
target_include_directories(hyperbike_native_physics PRIVATE "${BOX2D_SOURCE}")
target_link_libraries(hyperbike_native_physics PRIVATE godot::cpp Box2D)
set_target_properties(hyperbike_native_physics PROPERTIES
    LIBRARY_OUTPUT_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/bin"
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/bin"
    CXX_VISIBILITY_PRESET hidden
)
if(APPLE)
    set(EXTENSION_PLATFORM macos)
elseif(WIN32)
    set(EXTENSION_PLATFORM windows)
else()
    set(EXTENSION_PLATFORM linux)
endif()
add_custom_command(TARGET hyperbike_native_physics POST_BUILD
    COMMAND "${CMAKE_COMMAND}"
        "-DOUTPUT=${CMAKE_CURRENT_SOURCE_DIR}/bin/hyperbike_native_physics.gdextension"
        "-DLIBRARY=$<TARGET_FILE_NAME:hyperbike_native_physics>"
        "-DPLATFORM=${EXTENSION_PLATFORM}"
        -P "${CMAKE_CURRENT_SOURCE_DIR}/extension.cmake"
)
