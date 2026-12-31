Project(HyperBike)

set(CMAKE_MODULE_PATH 
  "${CMAKE_CURRENT_SOURCE_DIR}/cmake/"
)
include(PCHSupport)

ADD_DEFINITIONS(
	-D_USE_MATH_DEFINES
	-DBOOST_PYTHON_STATIC_LIB
	-DBOOST_PYTHON_NO_LIB
	-DBOOST_ALL_NO_LIB
	-DFTGL_LIBRARY_STATIC
	-DGLEW_STATIC
	-D_CRT_SECURE_NO_WARNINGS
	-DFLAC__NO_DLL
	-DFLAC__HAS_OGG
	-DFLAC__OVERFLOW_DETECT
	-DSTATICLIB
	-D_WIN32_WINNT=0x0501
	-D_CPPUNWIND
	-DSFML_STATIC
)

IF(MSVC)
ADD_DEFINITIONS(-D__WINDOWS_DS__)
ELSE(MSVC)
    IF(APPLE)
ADD_DEFINITIONS(-D__MACOSX_CORE__)
    ELSE(APPLE)
ADD_DEFINITIONS(-D__LINUX_ALSA__)
    ENDIF(APPLE)
ENDIF(MSVC)

CMAKE_MINIMUM_REQUIRED(VERSION 3.10)

IF(MSVC)

SET(CMAKE_CXX_FLAGS_DEBUG "${CMAKE_CXX_FLAGS_DEBUG} /EHsc /RTCsu /W3")
SET(CMAKE_C_FLAGS_DEBUG "${CMAKE_C_FLAGS_DEBUG} /EHsc /RTCsu /W3")

SET(CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE} /EHsc /DRELEASE_MODE /fp:fast /arch:SSE2 ")
SET(CMAKE_C_FLAGS_RELEASE "${CMAKE_C_FLAGS_RELEASE} /EHsc /DRELEASE_MODE /fp:fast /arch:SSE2 ")

SET(CMAKE_CXX_FLAGS_RELWITHDEBINFO "${CMAKE_CXX_FLAGS_RELWITHDEBINFO} /EHsc /fp:fast /arch:SSE2")
SET(CMAKE_C_FLAGS_RELWITHDEBINFO "${CMAKE_C_FLAGS_RELWITHDEBINFO} /EHsc /fp:fast /arch:SSE2")

SET(CMAKE_CXX_FLAGS_MINSIZEREL "${CMAKE_CXX_FLAGS_MINSIZEREL} /EHsc")
SET(CMAKE_C_FLAGS_MINSIZEREL "${CMAKE_C_FLAGS_MINSIZEREL} /EHsc")

#The above code does not work for setting the fp mode, try this
add_definitions(/fp:fast)

ELSE(MSVC)

IF(APPLE)
SET(CMAKE_CXX_STANDARD 14)
SET(CMAKE_CXX_FLAGS_DEBUG "${CMAKE_CXX_FLAGS_DEBUG} -g -Wall -Wno-unused-variable -Wno-deprecated-declarations")
SET(CMAKE_C_FLAGS_DEBUG "${CMAKE_C_FLAGS_DEBUG} -g -Wall -Wno-unused-variable -Wno-deprecated-declarations")

SET(CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE} -g -DRELEASE_MODE -DNDEBUG -Wno-deprecated-declarations")
SET(CMAKE_C_FLAGS_RELEASE "${CMAKE_C_FLAGS_RELEASE} -g -DRELEASE_MODE -DNDEBUG -Wno-deprecated-declarations")

SET(CMAKE_CXX_FLAGS_RELWITHDEBINFO "${CMAKE_CXX_FLAGS_RELWITHDEBINFO} -g -DNDEBUG -Wno-deprecated-declarations")
SET(CMAKE_C_FLAGS_RELWITHDEBINFO "${CMAKE_C_FLAGS_RELWITHDEBINFO} -g -DNDEBUG -Wno-deprecated-declarations")
ELSE(APPLE)
SET(CMAKE_CXX_FLAGS_DEBUG "${CMAKE_CXX_FLAGS_DEBUG} -g -Wall -Wno-unused-variable -static-libgcc -static-libstdc++")
SET(CMAKE_C_FLAGS_DEBUG "${CMAKE_C_FLAGS_DEBUG} -g -Wall -Wno-unused-variable -static-libgcc")

SET(CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE} -g -DRELEASE_MODE -msse2 -DNDEBUG -static-libgcc -static-libstdc++")
SET(CMAKE_C_FLAGS_RELEASE "${CMAKE_C_FLAGS_RELEASE} -g -DRELEASE_MODE -msse2 -DNDEBUG -static-libgcc")

SET(CMAKE_CXX_FLAGS_RELWITHDEBINFO "${CMAKE_CXX_FLAGS_RELWITHDEBINFO} -g -msse2 -DNDEBUG -static-libgcc -static-libstdc++")
SET(CMAKE_C_FLAGS_RELWITHDEBINFO "${CMAKE_C_FLAGS_RELWITHDEBINFO} -g -msse2 -DNDEBUG -static-libgcc")

IF(MINGW)
ELSE(MINGW)
SET(CMAKE_CXX_FLAGS_DEBUG "${CMAKE_CXX_FLAGS_DEBUG} -rdynamic")
SET(CMAKE_C_FLAGS_DEBUG "${CMAKE_C_FLAGS_DEBUG} -rdynamic")

SET(CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE} -rdynamic")
SET(CMAKE_C_FLAGS_RELEASE "${CMAKE_C_FLAGS_RELEASE} -rdynamic")

SET(CMAKE_CXX_FLAGS_RELWITHDEBINFO "${CMAKE_CXX_FLAGS_RELWITHDEBINFO} -rdynamic")
SET(CMAKE_C_FLAGS_RELWITHDEBINFO "${CMAKE_C_FLAGS_RELWITHDEBINFO} -rdynamic")
ENDIF(MINGW)
ENDIF(APPLE)

ENDIF(MSVC)

IF(NOT MYPROJ_RAN_ONCE)
	SET(MYPROJ_RAN_ONCE 1 CACHE INTERNAL "")

	SET(
		CMAKE_INSTALL_PREFIX
		"${CMAKE_SOURCE_DIR}/out/"
		CACHE
		PATH
		"Install path prefix, prepended onto install directories."
		FORCE
		)

	SET(
		EXECUTABLE_OUTPUT_PATH
		"${CMAKE_SOURCE_DIR}/out/"
		CACHE
		PATH
		"Single output directory for building all executables."
		FORCE
		)

	SET(
		LIBRARY_OUTPUT_PATH
		"${CMAKE_SOURCE_DIR}/out/"
		CACHE
		PATH
		"Single output directory for building all libraries."
		FORCE
		)

	SET(
		CMAKE_BUILD_TYPE
		"Release"
		CACHE
		STRING
		"Description: Choose the type of build, options are: None(CMAKE_CXX_FLAGS or CMAKE_C_FLAGS used) Debug Release RelWithDebInfo MinSizeRel."
		FORCE
		)

ENDIF(NOT MYPROJ_RAN_ONCE)

SET(
	BOOST_ROOT
	"../../Libraries/boost-trunk"
	CACHE
	PATH 
	"Boost Base Directory"
	)

SET(
	JGTL_INCLUDE
	"../JGTL/include"
	CACHE
	PATH 
	"JGTL include Directory"
	)

SET(
	BOX2D_INCLUDE
	"../../Libraries/Box2D/Box2D/out32/include"
	CACHE
	PATH 
	"Box2D include Directory"
	)

SET(
	OPENAL_INCLUDE
	"../../Libraries/openal-soft/include"
	CACHE
	PATH 
	"SDL include Directory"
	)

SET(
	RAKNET_INCLUDE
	"../../Libraries/RakNet32/Source"
	CACHE
	PATH 
	"RakNet include Directory"
	)
	
INCLUDE_DIRECTORIES(
	include
	guichan-0.8.2/include
	SPARK_1_05_04/include
	ftgl-2.1.3/src
	ftgl-2.1.3/msvc
	freetype-2.4.3/include
	libsndfile-1.0.23/src/
	SFML/include
	SFML/src
	libvorbis-1.3.1/include/
	libvorbis-1.3.1/lib/
	libogg-1.2.0/include
	flac-1.2.1/include/
	flac-1.2.1/include/share
	flac-1.2.1/include/private
	flac-1.2.1/src/
	flac-1.2.1/src/libFLAC/include
	flac-1.2.1/src/share/replaygain_synthesis/include/
	${BOOST_ROOT}
	${JGTL_INCLUDE}
	${BOX2D_INCLUDE}
	${OPENAL_INCLUDE}
	${RAKNET_INCLUDE}
	miniupnpc-1.4.20100609
	libjpeg
	GLEW
	jsoncpp/include
	zlib
	)
IF(MSVC)
INCLUDE_DIRECTORIES(
	C:/Programming/C99_Support/msvc/
)
ENDIF(MSVC)

SET(
	BOX2D_LIB
	"${CMAKE_CURRENT_SOURCE_DIR}/../../Libraries/Box2D/Box2D/out32/lib"
	CACHE
	PATH 
	"Box2D include Directory"
	)

SET(
	OPENAL_LIB
	"${CMAKE_CURRENT_SOURCE_DIR}/../../Libraries/openal-soft/out"
	CACHE
	PATH 
	"OpenAL Library Directory"
	)

SET(
	RAKNET_LIB
	"${CMAKE_CURRENT_SOURCE_DIR}/../../Libraries/RakNet32/Lib"
	CACHE
	PATH 
	"RakNet library Directory"
	)

SET(
	BOOST_LIB
	"${CMAKE_CURRENT_SOURCE_DIR}/../../Libraries/boost-trunk/stage32/lib"
	CACHE
	PATH 
	"boost library Directory"
	)


IF(WIN32)
SET(
	BOOST_LIB_PREFIX_NAME
	"lib"
	CACHE
	STRING 
	"Boost prefix"
	)
SET(
	BOOST_LIB_EXT_NAME_DEBUG
	"mt-sgd"
	CACHE
	STRING 
	"Boost debug extension"
	)
SET(
	BOOST_LIB_EXT_NAME_RELEASE
	"mt-s"
	CACHE
	STRING 
	"Boost Release extension"
	)
SET(
	RAKNET_LIB_NAME_RELEASE
	"RakNetLibStatic"
	CACHE
	STRING
	"RakNet Library Name"
)
SET(
	RAKNET_LIB_NAME_DEBUG
	"RakNetLibStaticDebug"
	CACHE
	STRING
	"RakNet Library Name"
)
ELSE(WIN32)
SET(
	BOOST_LIB_PREFIX_NAME
	""
	CACHE
	STRING 
	"Boost prefix"
	)
SET(
	BOOST_LIB_EXT_NAME_DEBUG
	"mt-d"
	CACHE
	STRING 
	"Boost debug extension"
	)
SET(
	BOOST_LIB_EXT_NAME_RELEASE
	"mt"
	CACHE
	STRING 
	"Boost Release extension"
	)
SET(
	RAKNET_LIB_NAME_RELEASE
	"RakNetStatic"
	CACHE
	STRING
	"RakNet Library Name"
)
SET(
	RAKNET_LIB_NAME_DEBUG
	"RakNetStatic"
	CACHE
	STRING
	"RakNet Library Name"
)
 ENDIF(WIN32)

LINK_DIRECTORIES(
    ${BOX2D_LIB}
    ${OPENAL_LIB}
    ${BOOST_LIB}
    ${RAKNET_LIB}
    ${LIBRARY_OUTPUT_PATH}
	)

IF(MINGW)
LINK_DIRECTORIES(
/c/DirectXSDK/Lib/x86
#/c/Libraries/portaudio/out_mingw/lib/
)
ENDIF(MINGW)

#SOURCE_GROUP("GUI Library" REGULAR_EXPRESSION guichan)
#SOURCE_GROUP("Particle Library" REGULAR_EXPRESSION SPARK_1_05_04)
#SOURCE_GROUP("FreeType Library" REGULAR_EXPRESSION freetype-2.4.3)
#SOURCE_GROUP("FTGL Library" REGULAR_EXPRESSION ftgl-2.1.3)

ADD_LIBRARY(
	FreeType
	STATIC

freetype-2.4.3/src/autofit/autofit.c
freetype-2.4.3/src/bdf/bdf.c
freetype-2.4.3/src/cff/cff.c
freetype-2.4.3/src/base/ftbase.c
freetype-2.4.3/src/base/ftbitmap.c
freetype-2.4.3/src/cache/ftcache.c
freetype-2.4.3/src/base/ftdebug.c
freetype-2.4.3/src/base/ftfstype.c
freetype-2.4.3/src/base/ftgasp.c
freetype-2.4.3/src/base/ftglyph.c
freetype-2.4.3/src/gzip/ftgzip.c
freetype-2.4.3/src/base/ftinit.c
freetype-2.4.3/src/lzw/ftlzw.c
freetype-2.4.3/src/base/ftstroke.c
freetype-2.4.3/src/base/ftsystem.c
freetype-2.4.3/src/smooth/smooth.c

freetype-2.4.3/src/base/ftbbox.c
freetype-2.4.3/src/base/ftgxval.c
freetype-2.4.3/src/base/ftlcdfil.c
freetype-2.4.3/src/base/ftmm.c
freetype-2.4.3/src/base/ftotval.c
freetype-2.4.3/src/base/ftpatent.c
freetype-2.4.3/src/base/ftpfr.c
freetype-2.4.3/src/base/ftsynth.c
freetype-2.4.3/src/base/fttype1.c
freetype-2.4.3/src/base/ftwinfnt.c
freetype-2.4.3/src/base/ftxf86.c
freetype-2.4.3/src/pcf/pcf.c
freetype-2.4.3/src/pfr/pfr.c
freetype-2.4.3/src/psaux/psaux.c
freetype-2.4.3/src/pshinter/pshinter.c
freetype-2.4.3/src/psnames/psmodule.c
freetype-2.4.3/src/raster/raster.c
freetype-2.4.3/src/sfnt/sfnt.c
freetype-2.4.3/src/truetype/truetype.c
freetype-2.4.3/src/type1/type1.c
freetype-2.4.3/src/cid/type1cid.c
freetype-2.4.3/src/type42/type42.c
freetype-2.4.3/src/winfonts/winfnt.c
)
SET_TARGET_PROPERTIES(FreeType PROPERTIES DEBUG_POSTFIX _d)
SET_PROPERTY(TARGET FreeType APPEND PROPERTY COMPILE_DEFINITIONS FT2_BUILD_LIBRARY)

ADD_LIBRARY(
	FTGL
	STATIC

ftgl-2.1.3/src/FTBuffer.cpp
ftgl-2.1.3/src/FTCharmap.cpp
ftgl-2.1.3/src/FTCharmap.h
ftgl-2.1.3/src/FTCharToGlyphIndexMap.h
ftgl-2.1.3/src/FTContour.cpp
ftgl-2.1.3/src/FTContour.h
ftgl-2.1.3/src/FTFace.cpp
ftgl-2.1.3/src/FTFace.h
ftgl-2.1.3/src/FTFont/FTBitmapFont.cpp
ftgl-2.1.3/src/FTFont/FTBitmapFontImpl.h
ftgl-2.1.3/src/FTFont/FTBufferFont.cpp
ftgl-2.1.3/src/FTFont/FTBufferFontImpl.h
ftgl-2.1.3/src/FTFont/FTExtrudeFont.cpp
ftgl-2.1.3/src/FTFont/FTExtrudeFontImpl.h
ftgl-2.1.3/src/FTFont/FTFont.cpp
ftgl-2.1.3/src/FTFont/FTFontGlue.cpp
ftgl-2.1.3/src/FTFont/FTFontImpl.h
ftgl-2.1.3/src/FTFont/FTOutlineFont.cpp
ftgl-2.1.3/src/FTFont/FTOutlineFontImpl.h
ftgl-2.1.3/src/FTFont/FTPixmapFont.cpp
ftgl-2.1.3/src/FTFont/FTPixmapFontImpl.h
ftgl-2.1.3/src/FTFont/FTPolygonFont.cpp
ftgl-2.1.3/src/FTFont/FTPolygonFontImpl.h
ftgl-2.1.3/src/FTFont/FTTextureFont.cpp
ftgl-2.1.3/src/FTFont/FTTextureFontImpl.h
ftgl-2.1.3/src/FTGL/FTBBox.h
ftgl-2.1.3/src/FTGL/FTBitmapGlyph.h
ftgl-2.1.3/src/FTGL/FTBuffer.h
ftgl-2.1.3/src/FTGL/FTBufferFont.h
ftgl-2.1.3/src/FTGL/FTBufferGlyph.h
ftgl-2.1.3/src/FTGL/FTExtrdGlyph.h
ftgl-2.1.3/src/FTGL/FTFont.h
ftgl-2.1.3/src/FTGL/ftgl.h
ftgl-2.1.3/src/FTGL/FTGLBitmapFont.h
ftgl-2.1.3/src/FTGL/FTGLExtrdFont.h
ftgl-2.1.3/src/FTGL/FTGLOutlineFont.h
ftgl-2.1.3/src/FTGL/FTGLPixmapFont.h
ftgl-2.1.3/src/FTGL/FTGLPolygonFont.h
ftgl-2.1.3/src/FTGL/FTGLTextureFont.h
ftgl-2.1.3/src/FTGL/FTGlyph.h
ftgl-2.1.3/src/FTGL/FTLayout.h
ftgl-2.1.3/src/FTGL/FTOutlineGlyph.h
ftgl-2.1.3/src/FTGL/FTPixmapGlyph.h
ftgl-2.1.3/src/FTGL/FTPoint.h
ftgl-2.1.3/src/FTGL/FTPolyGlyph.h
ftgl-2.1.3/src/FTGL/FTSimpleLayout.h
ftgl-2.1.3/src/FTGL/FTTextureGlyph.h
ftgl-2.1.3/src/FTGlyph
ftgl-2.1.3/src/FTGlyph/FTBitmapGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTBitmapGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTBufferGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTBufferGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTExtrudeGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTExtrudeGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTGlyphGlue.cpp
ftgl-2.1.3/src/FTGlyph/FTGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTOutlineGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTOutlineGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTPixmapGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTPixmapGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTPolygonGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTPolygonGlyphImpl.h
ftgl-2.1.3/src/FTGlyph/FTTextureGlyph.cpp
ftgl-2.1.3/src/FTGlyph/FTTextureGlyphImpl.h
ftgl-2.1.3/src/FTGlyphContainer.cpp
ftgl-2.1.3/src/FTGlyphContainer.h
ftgl-2.1.3/src/FTInternals.h
ftgl-2.1.3/src/FTLayout/FTLayout.cpp
ftgl-2.1.3/src/FTLayout/FTLayoutGlue.cpp
ftgl-2.1.3/src/FTLayout/FTLayoutImpl.h
ftgl-2.1.3/src/FTLayout/FTSimpleLayout.cpp
ftgl-2.1.3/src/FTLayout/FTSimpleLayoutImpl.h
ftgl-2.1.3/src/FTLibrary.cpp
ftgl-2.1.3/src/FTLibrary.h
ftgl-2.1.3/src/FTList.h
ftgl-2.1.3/src/FTPoint.cpp
ftgl-2.1.3/src/FTSize.cpp
ftgl-2.1.3/src/FTSize.h
ftgl-2.1.3/src/FTUnicode.h
ftgl-2.1.3/src/FTVector.h
ftgl-2.1.3/src/FTVectoriser.cpp
ftgl-2.1.3/src/FTVectoriser.h
)
SET_TARGET_PROPERTIES(FTGL PROPERTIES DEBUG_POSTFIX _d)

ADD_LIBRARY(
	GUIChan
	STATIC

#guichan-0.8.2/examples/action.hpp
#guichan-0.8.2/examples/allegro.hpp
#guichan-0.8.2/examples/allegroaction.cpp
#guichan-0.8.2/examples/allegrohelloworld.cpp
#guichan-0.8.2/examples/allegrowidgets.cpp
#guichan-0.8.2/examples/guichan_sfml_demo.cpp
#guichan-0.8.2/examples/helloworld.hpp
#guichan-0.8.2/examples/hge.hpp
#guichan-0.8.2/examples/hgeaction.cpp
#guichan-0.8.2/examples/hgehelloworld.cpp
#guichan-0.8.2/examples/hgewidgets.cpp
#guichan-0.8.2/examples/openglallegro.hpp
#guichan-0.8.2/examples/openglallegroaction.cpp
#guichan-0.8.2/examples/openglallegrohelloworld.cpp
#guichan-0.8.2/examples/openglallegrowidgets.cpp
#guichan-0.8.2/examples/openglhelloworld.cpp
#guichan-0.8.2/examples/openglsdl.hpp
#guichan-0.8.2/examples/openglsdlaction.cpp
#guichan-0.8.2/examples/openglsdlhelloworld.cpp
#guichan-0.8.2/examples/openglsdlwidgets.cpp
#guichan-0.8.2/examples/openglwidgets.cpp
#guichan-0.8.2/examples/openlayer.hpp
#guichan-0.8.2/examples/openlayerwidgets.cpp
#guichan-0.8.2/examples/sdl.hpp
#guichan-0.8.2/examples/sdlaction.cpp
#guichan-0.8.2/examples/sdlhelloworld.cpp
#guichan-0.8.2/examples/sdlwidgets.cpp
#guichan-0.8.2/examples/widgets.hpp
guichan-0.8.2/include/config.hpp
guichan-0.8.2/include/guichan/actionevent.hpp
guichan-0.8.2/include/guichan/actionlistener.hpp
guichan-0.8.2/include/guichan/allegro/allegrofont.hpp
guichan-0.8.2/include/guichan/allegro/allegrographics.hpp
guichan-0.8.2/include/guichan/allegro/allegroimage.hpp
guichan-0.8.2/include/guichan/allegro/allegroimageloader.hpp
guichan-0.8.2/include/guichan/allegro/allegroinput.hpp
guichan-0.8.2/include/guichan/allegro.hpp
guichan-0.8.2/include/guichan/basiccontainer.hpp
guichan-0.8.2/include/guichan/cliprectangle.hpp
guichan-0.8.2/include/guichan/color.hpp
#guichan-0.8.2/include/guichan/contrib/allegro/allegroglyphkeeperfont.hpp
#guichan-0.8.2/include/guichan/contrib/opengl/oglftfont.hpp
#guichan-0.8.2/include/guichan/contrib/sdl/sdltruetypefont.hpp
guichan-0.8.2/include/guichan/contrib/widgets/adjustingcontainer.hpp
guichan-0.8.2/include/guichan/deathlistener.hpp
guichan-0.8.2/include/guichan/defaultfont.hpp
guichan-0.8.2/include/guichan/event.hpp
guichan-0.8.2/include/guichan/exception.hpp
guichan-0.8.2/include/guichan/focushandler.hpp
guichan-0.8.2/include/guichan/focuslistener.hpp
guichan-0.8.2/include/guichan/font.hpp
guichan-0.8.2/include/guichan/genericinput.hpp
guichan-0.8.2/include/guichan/glut.hpp
guichan-0.8.2/include/guichan/graphics.hpp
guichan-0.8.2/include/guichan/gui.hpp
#guichan-0.8.2/include/guichan/hge/hgegraphics.hpp
#guichan-0.8.2/include/guichan/hge/hgeimage.hpp
#guichan-0.8.2/include/guichan/hge/hgeimagefont.hpp
#guichan-0.8.2/include/guichan/hge/hgeimageloader.hpp
#guichan-0.8.2/include/guichan/hge/hgeinput.hpp
#guichan-0.8.2/include/guichan/hge.hpp
guichan-0.8.2/include/guichan/image.hpp
guichan-0.8.2/include/guichan/imagefont.hpp
guichan-0.8.2/include/guichan/imageloader.hpp
guichan-0.8.2/include/guichan/input.hpp
guichan-0.8.2/include/guichan/inputevent.hpp
guichan-0.8.2/include/guichan/key.hpp
guichan-0.8.2/include/guichan/keyevent.hpp
guichan-0.8.2/include/guichan/keyinput.hpp
guichan-0.8.2/include/guichan/keylistener.hpp
guichan-0.8.2/include/guichan/listmodel.hpp
guichan-0.8.2/include/guichan/mouseevent.hpp
guichan-0.8.2/include/guichan/mouseinput.hpp
guichan-0.8.2/include/guichan/mouselistener.hpp
guichan-0.8.2/include/guichan/opengl/openglallegroimageloader.hpp
guichan-0.8.2/include/guichan/opengl/openglgraphics.hpp
guichan-0.8.2/include/guichan/opengl/openglimage.hpp
guichan-0.8.2/include/guichan/opengl/openglsdlimageloader.hpp
guichan-0.8.2/include/guichan/opengl.hpp
#guichan-0.8.2/include/guichan/openlayer/openlayerfont.hpp
#guichan-0.8.2/include/guichan/openlayer/openlayergraphics.hpp
#guichan-0.8.2/include/guichan/openlayer/openlayerimage.hpp
#guichan-0.8.2/include/guichan/openlayer/openlayerimageloader.hpp
#guichan-0.8.2/include/guichan/openlayer/openlayerinput.hpp
#guichan-0.8.2/include/guichan/openlayer.hpp
guichan-0.8.2/include/guichan/platform.hpp
guichan-0.8.2/include/guichan/rectangle.hpp
#guichan-0.8.2/include/guichan/sdl/sdlgraphics.hpp
#guichan-0.8.2/include/guichan/sdl/sdlimage.hpp
#guichan-0.8.2/include/guichan/sdl/sdlimageloader.hpp
#guichan-0.8.2/include/guichan/sdl/sdlinput.hpp
#guichan-0.8.2/include/guichan/sdl/sdlpixel.hpp
#guichan-0.8.2/include/guichan/sdl.hpp
guichan-0.8.2/include/guichan/selectionevent.hpp
guichan-0.8.2/include/guichan/selectionlistener.hpp
guichan-0.8.2/include/guichan/sfml/sfmlfont.hpp
guichan-0.8.2/include/guichan/sfml/sfmlgraphics.hpp
guichan-0.8.2/include/guichan/sfml/sfmlimage.hpp
guichan-0.8.2/include/guichan/sfml/sfmlimageloader.hpp
guichan-0.8.2/include/guichan/sfml/sfmlinput.hpp
guichan-0.8.2/include/guichan/sfml.hpp
guichan-0.8.2/include/guichan/widget.hpp
guichan-0.8.2/include/guichan/widgetlistener.hpp
guichan-0.8.2/include/guichan/widgets/button.hpp
guichan-0.8.2/include/guichan/widgets/checkbox.hpp
guichan-0.8.2/include/guichan/widgets/container.hpp
guichan-0.8.2/include/guichan/widgets/dropdown.hpp
guichan-0.8.2/include/guichan/widgets/icon.hpp
guichan-0.8.2/include/guichan/widgets/iconbutton.hpp
guichan-0.8.2/include/guichan/widgets/imagebutton.hpp
guichan-0.8.2/include/guichan/widgets/label.hpp
guichan-0.8.2/include/guichan/widgets/listbox.hpp
guichan-0.8.2/include/guichan/widgets/radiobutton.hpp
guichan-0.8.2/include/guichan/widgets/scrollarea.hpp
guichan-0.8.2/include/guichan/widgets/slider.hpp
guichan-0.8.2/include/guichan/widgets/tab.hpp
guichan-0.8.2/include/guichan/widgets/tabbedarea.hpp
guichan-0.8.2/include/guichan/widgets/textbox.hpp
guichan-0.8.2/include/guichan/widgets/textfield.hpp
guichan-0.8.2/include/guichan/widgets/window.hpp
guichan-0.8.2/include/guichan/x.hpp
guichan-0.8.2/include/guichan.hpp
guichan-0.8.2/src/actionevent.cpp
#guichan-0.8.2/src/allegro/allegro.cpp
#guichan-0.8.2/src/allegro/allegrofont.cpp
#guichan-0.8.2/src/allegro/allegrographics.cpp
#guichan-0.8.2/src/allegro/allegroimage.cpp
#guichan-0.8.2/src/allegro/allegroimageloader.cpp
#guichan-0.8.2/src/allegro/allegroinput.cpp
guichan-0.8.2/src/basiccontainer.cpp
guichan-0.8.2/src/cliprectangle.cpp
guichan-0.8.2/src/color.cpp
#guichan-0.8.2/src/contrib/allegro/allegroglyphkeeperfont.cpp
#guichan-0.8.2/src/contrib/opengl/oglftfont.cpp
#guichan-0.8.2/src/contrib/sdl/sdltruetypefont.cpp
guichan-0.8.2/src/contrib/widgets/adjustingcontainer.cpp
guichan-0.8.2/src/defaultfont.cpp
guichan-0.8.2/src/event.cpp
guichan-0.8.2/src/exception.cpp
guichan-0.8.2/src/focushandler.cpp
guichan-0.8.2/src/font.cpp
guichan-0.8.2/src/genericinput.cpp
guichan-0.8.2/src/graphics.cpp
guichan-0.8.2/src/gui.cpp
guichan-0.8.2/src/guichan.cpp
#guichan-0.8.2/src/hge/hgegraphics.cpp
#guichan-0.8.2/src/hge/hgeimage.cpp
#guichan-0.8.2/src/hge/hgeimagefont.cpp
#guichan-0.8.2/src/hge/hgeimageloader.cpp
#guichan-0.8.2/src/hge/hgeinput.cpp
guichan-0.8.2/src/image.cpp
guichan-0.8.2/src/imagefont.cpp
guichan-0.8.2/src/inputevent.cpp
guichan-0.8.2/src/key.cpp
guichan-0.8.2/src/keyevent.cpp
guichan-0.8.2/src/keyinput.cpp
guichan-0.8.2/src/mouseevent.cpp
guichan-0.8.2/src/mouseinput.cpp
guichan-0.8.2/src/opengl/opengl.cpp
guichan-0.8.2/src/opengl/openglgraphics.cpp
guichan-0.8.2/src/opengl/openglimage.cpp
#guichan-0.8.2/src/openlayer/openlayer.cpp
#guichan-0.8.2/src/openlayer/openlayerfont.cpp
#guichan-0.8.2/src/openlayer/openlayergraphics.cpp
#guichan-0.8.2/src/openlayer/openlayerimage.cpp
#guichan-0.8.2/src/openlayer/openlayerimageloader.cpp
#guichan-0.8.2/src/openlayer/openlayerinput.cpp
guichan-0.8.2/src/rectangle.cpp
#guichan-0.8.2/src/sdl/sdl.cpp
#guichan-0.8.2/src/sdl/sdlgraphics.cpp
#guichan-0.8.2/src/sdl/sdlimage.cpp
#guichan-0.8.2/src/sdl/sdlimageloader.cpp
#guichan-0.8.2/src/sdl/sdlinput.cpp
guichan-0.8.2/src/selectionevent.cpp
guichan-0.8.2/src/sfml/sfmlfont.cpp
guichan-0.8.2/src/sfml/sfmlgraphics.cpp
guichan-0.8.2/src/sfml/sfmlimage.cpp
guichan-0.8.2/src/sfml/sfmlimageloader.cpp
guichan-0.8.2/src/sfml/sfmlinput.cpp
guichan-0.8.2/src/widget.cpp
guichan-0.8.2/src/widgets/button.cpp
guichan-0.8.2/src/widgets/checkbox.cpp
guichan-0.8.2/src/widgets/container.cpp
guichan-0.8.2/src/widgets/dropdown.cpp
guichan-0.8.2/src/widgets/icon.cpp
guichan-0.8.2/src/widgets/iconbutton.cpp
guichan-0.8.2/src/widgets/imagebutton.cpp
guichan-0.8.2/src/widgets/label.cpp
guichan-0.8.2/src/widgets/listbox.cpp
guichan-0.8.2/src/widgets/radiobutton.cpp
guichan-0.8.2/src/widgets/scrollarea.cpp
guichan-0.8.2/src/widgets/slider.cpp
guichan-0.8.2/src/widgets/tab.cpp
guichan-0.8.2/src/widgets/tabbedarea.cpp
guichan-0.8.2/src/widgets/textbox.cpp
guichan-0.8.2/src/widgets/textfield.cpp
guichan-0.8.2/src/widgets/window.cpp
)
SET_TARGET_PROPERTIES(GUIChan PROPERTIES DEBUG_POSTFIX _d)

IF(WIN32)
SET(
    SFML_OS_SPECIFIC
    
SFML/src/SFML/Graphics/Win32/RenderImageImplPBuffer.hpp

SFML/src/SFML/Graphics/Win32/RenderImageImplPBuffer.cpp

SFML/src/SFML/Network/Win32/SocketImpl.hpp

SFML/src/SFML/Network/Win32/SocketImpl.cpp
    
SFML/src/SFML/System/Win32/MutexImpl.hpp
SFML/src/SFML/System/Win32/Platform.hpp
SFML/src/SFML/System/Win32/ThreadImpl.hpp
SFML/src/SFML/System/Win32/ThreadLocalImpl.hpp

SFML/src/SFML/System/Win32/MutexImpl.cpp
SFML/src/SFML/System/Win32/Platform.cpp
SFML/src/SFML/System/Win32/ThreadImpl.cpp
SFML/src/SFML/System/Win32/ThreadLocalImpl.cpp

SFML/src/SFML/Window/Win32/Joystick.cpp
SFML/src/SFML/Window/Win32/Joystick.hpp
SFML/src/SFML/Window/Win32/VideoModeImpl.cpp
SFML/src/SFML/Window/Win32/WglContext.cpp
SFML/src/SFML/Window/Win32/WglContext.hpp
SFML/src/SFML/Window/Win32/WindowImplWin32.cpp
SFML/src/SFML/Window/Win32/WindowImplWin32.hpp
)
ELSE(WIN32)
    IF(APPLE)
SET(
    SFML_OS_SPECIFIC

SFML/src/SFML/Network/Unix/SocketImpl.cpp

SFML/src/SFML/System/Unix/Initializer.cpp
SFML/src/SFML/System/Unix/MutexImpl.cpp
SFML/src/SFML/System/Unix/Platform.cpp
SFML/src/SFML/System/Unix/Platform.hpp
SFML/src/SFML/System/Unix/ThreadImpl.cpp
SFML/src/SFML/System/Unix/ThreadLocalImpl.cpp

SFML/src/SFML/Window/OSX/Joystick.cpp
SFML/src/SFML/Window/OSX/Joystick.hpp
SFML/src/SFML/Window/OSX/SFApplication.m
SFML/src/SFML/Window/OSX/SFContext.hpp
SFML/src/SFML/Window/OSX/SFContext.mm
SFML/src/SFML/Window/OSX/SFOpenGLView.h
SFML/src/SFML/Window/OSX/SFOpenGLView.mm
SFML/src/SFML/Window/OSX/SFWindow.m
SFML/src/SFML/Window/OSX/SFWindowWrapper.h
SFML/src/SFML/Window/OSX/SFWindowWrapper.mm
SFML/src/SFML/Window/OSX/VideoModeImpl.cpp
SFML/src/SFML/Window/OSX/WindowImplCocoa.hpp
SFML/src/SFML/Window/OSX/WindowImplCocoa.mm
)
    ELSE(APPLE)
SET(
    SFML_OS_SPECIFIC

SFML/src/SFML/Network/Unix/SocketImpl.cpp

SFML/src/SFML/Graphics/Linux/RenderImageImplPBuffer.cpp

SFML/src/SFML/System/Unix/Initializer.cpp
SFML/src/SFML/System/Unix/MutexImpl.cpp
SFML/src/SFML/System/Unix/Platform.cpp
SFML/src/SFML/System/Unix/ThreadImpl.cpp
SFML/src/SFML/System/Unix/ThreadLocalImpl.cpp

SFML/src/SFML/Window/Linux/Joystick.cpp
SFML/src/SFML/Window/Linux/GlxContext.cpp
SFML/src/SFML/Window/Linux/VideoModeImpl.cpp
SFML/src/SFML/Window/Linux/WindowImplX11.cpp
)
    ENDIF(APPLE)
ENDIF(WIN32)

ADD_LIBRARY(
	SFML
	STATIC
	
	${SFML_OS_SPECIFIC}

#libvorbis-1.3.1/examples/chaining_example.c
#libvorbis-1.3.1/examples/decoder_example.c
#libvorbis-1.3.1/examples/encoder_example.c
#libvorbis-1.3.1/examples/seeking_example.c
#libvorbis-1.3.1/examples/vorbisfile_example.c
libvorbis-1.3.1/include/vorbis/codec.h
libvorbis-1.3.1/include/vorbis/vorbisenc.h
libvorbis-1.3.1/include/vorbis/vorbisfile.h
libvorbis-1.3.1/lib/analysis.c
libvorbis-1.3.1/lib/backends.h
#libvorbis-1.3.1/lib/barkmel.c
libvorbis-1.3.1/lib/bitrate.c
libvorbis-1.3.1/lib/bitrate.h
libvorbis-1.3.1/lib/block.c
libvorbis-1.3.1/lib/books/coupled/res_books_51.h
libvorbis-1.3.1/lib/books/coupled/res_books_stereo.h
libvorbis-1.3.1/lib/books/floor/floor_books.h
libvorbis-1.3.1/lib/books/uncoupled/res_books_uncoupled.h
libvorbis-1.3.1/lib/codebook.c
libvorbis-1.3.1/lib/codebook.h
libvorbis-1.3.1/lib/codec_internal.h
libvorbis-1.3.1/lib/envelope.c
libvorbis-1.3.1/lib/envelope.h
libvorbis-1.3.1/lib/floor0.c
libvorbis-1.3.1/lib/floor1.c
libvorbis-1.3.1/lib/highlevel.h
libvorbis-1.3.1/lib/info.c
libvorbis-1.3.1/lib/lookup.c
libvorbis-1.3.1/lib/lookup.h
libvorbis-1.3.1/lib/lookup_data.h
libvorbis-1.3.1/lib/lpc.c
libvorbis-1.3.1/lib/lpc.h
libvorbis-1.3.1/lib/lsp.c
libvorbis-1.3.1/lib/lsp.h
libvorbis-1.3.1/lib/mapping0.c
libvorbis-1.3.1/lib/masking.h
libvorbis-1.3.1/lib/mdct.c
libvorbis-1.3.1/lib/mdct.h
libvorbis-1.3.1/lib/misc.h
libvorbis-1.3.1/lib/modes/floor_all.h
libvorbis-1.3.1/lib/modes/psych_11.h
libvorbis-1.3.1/lib/modes/psych_16.h
libvorbis-1.3.1/lib/modes/psych_44.h
libvorbis-1.3.1/lib/modes/psych_8.h
libvorbis-1.3.1/lib/modes/residue_16.h
libvorbis-1.3.1/lib/modes/residue_44.h
libvorbis-1.3.1/lib/modes/residue_44p51.h
libvorbis-1.3.1/lib/modes/residue_44u.h
libvorbis-1.3.1/lib/modes/residue_8.h
libvorbis-1.3.1/lib/modes/setup_11.h
libvorbis-1.3.1/lib/modes/setup_16.h
libvorbis-1.3.1/lib/modes/setup_22.h
libvorbis-1.3.1/lib/modes/setup_32.h
libvorbis-1.3.1/lib/modes/setup_44.h
libvorbis-1.3.1/lib/modes/setup_44p51.h
libvorbis-1.3.1/lib/modes/setup_44u.h
libvorbis-1.3.1/lib/modes/setup_8.h
libvorbis-1.3.1/lib/modes/setup_X.h
libvorbis-1.3.1/lib/os.h
libvorbis-1.3.1/lib/psy.c
libvorbis-1.3.1/lib/psy.h
#libvorbis-1.3.1/lib/psytune.c
libvorbis-1.3.1/lib/registry.c
libvorbis-1.3.1/lib/registry.h
libvorbis-1.3.1/lib/res0.c
libvorbis-1.3.1/lib/scales.h
libvorbis-1.3.1/lib/sharedbook.c
libvorbis-1.3.1/lib/smallft.c
libvorbis-1.3.1/lib/smallft.h
libvorbis-1.3.1/lib/synthesis.c
#libvorbis-1.3.1/lib/tone.c
libvorbis-1.3.1/lib/vorbisenc.c
libvorbis-1.3.1/lib/vorbisfile.c
libvorbis-1.3.1/lib/window.c
libvorbis-1.3.1/lib/window.h
#libvorbis-1.3.1/macos/compat/strdup.c
#libvorbis-1.3.1/macos/compat/sys/types.h
#libvorbis-1.3.1/symbian/config.h
#libvorbis-1.3.1/test/test.c
#libvorbis-1.3.1/test/util.c
#libvorbis-1.3.1/test/util.h
#libvorbis-1.3.1/test/write_read.c
#libvorbis-1.3.1/test/write_read.h
#libvorbis-1.3.1/vq/bookutil.c
#libvorbis-1.3.1/vq/bookutil.h
#libvorbis-1.3.1/vq/distribution.c
#libvorbis-1.3.1/vq/huffbuild.c
#libvorbis-1.3.1/vq/latticebuild.c
#libvorbis-1.3.1/vq/latticetune.c
#libvorbis-1.3.1/vq/localcodebook.h
#libvorbis-1.3.1/vq/metrics.c
#libvorbis-1.3.1/vq/vqgen.c
#libvorbis-1.3.1/vq/vqgen.h

libogg-1.2.0/include/ogg/ogg.h
libogg-1.2.0/include/ogg/os_types.h
#libogg-1.2.0/macos/compat/strdup.c
#libogg-1.2.0/macos/compat/sys/types.h
libogg-1.2.0/src/bitwise.c
libogg-1.2.0/src/framing.c

#flac-1.2.1/examples/c/decode/file/main.c
#flac-1.2.1/examples/c/encode/file/main.c
#flac-1.2.1/examples/cpp/decode/file/main.cpp
#flac-1.2.1/examples/cpp/encode/file/main.cpp
flac-1.2.1/include/FLAC/all.h
flac-1.2.1/include/FLAC/assert.h
flac-1.2.1/include/FLAC/callback.h
flac-1.2.1/include/FLAC/export.h
flac-1.2.1/include/FLAC/format.h
flac-1.2.1/include/FLAC/metadata.h
flac-1.2.1/include/FLAC/ordinals.h
flac-1.2.1/include/FLAC/stream_decoder.h
flac-1.2.1/include/FLAC/stream_encoder.h
flac-1.2.1/include/FLAC++/all.h
flac-1.2.1/include/FLAC++/decoder.h
flac-1.2.1/include/FLAC++/encoder.h
flac-1.2.1/include/FLAC++/export.h
flac-1.2.1/include/FLAC++/metadata.h
flac-1.2.1/include/share/alloc.h
flac-1.2.1/include/share/getopt.h
flac-1.2.1/include/share/grabbag/cuesheet.h
flac-1.2.1/include/share/grabbag/file.h
flac-1.2.1/include/share/grabbag/picture.h
flac-1.2.1/include/share/grabbag/replaygain.h
flac-1.2.1/include/share/grabbag/seektable.h
flac-1.2.1/include/share/grabbag.h
flac-1.2.1/include/share/replaygain_analysis.h
flac-1.2.1/include/share/replaygain_synthesis.h
flac-1.2.1/include/share/utf8.h
flac-1.2.1/include/test_libs_common/file_utils_flac.h
flac-1.2.1/include/test_libs_common/metadata_utils.h
flac-1.2.1/src/flac/analyze.c
flac-1.2.1/src/flac/analyze.h
flac-1.2.1/src/flac/decode.c
flac-1.2.1/src/flac/decode.h
flac-1.2.1/src/flac/encode.c
flac-1.2.1/src/flac/encode.h
flac-1.2.1/src/flac/foreign_metadata.c
flac-1.2.1/src/flac/foreign_metadata.h
#flac-1.2.1/src/flac/iffscan.c
flac-1.2.1/src/flac/local_string_utils.c
flac-1.2.1/src/flac/local_string_utils.h
#flac-1.2.1/src/flac/main.c
flac-1.2.1/src/flac/utils.c
flac-1.2.1/src/flac/utils.h
flac-1.2.1/src/flac/vorbiscomment.c
flac-1.2.1/src/flac/vorbiscomment.h
flac-1.2.1/src/libFLAC/bitmath.c
flac-1.2.1/src/libFLAC/bitreader.c
flac-1.2.1/src/libFLAC/bitwriter.c
flac-1.2.1/src/libFLAC/cpu.c
flac-1.2.1/src/libFLAC/crc.c
flac-1.2.1/src/libFLAC/fixed.c
flac-1.2.1/src/libFLAC/float.c
flac-1.2.1/src/libFLAC/format.c
flac-1.2.1/src/libFLAC/ia32/nasm.h
flac-1.2.1/src/libFLAC/include/private/all.h
flac-1.2.1/src/libFLAC/include/private/bitmath.h
flac-1.2.1/src/libFLAC/include/private/bitreader.h
flac-1.2.1/src/libFLAC/include/private/bitwriter.h
flac-1.2.1/src/libFLAC/include/private/cpu.h
flac-1.2.1/src/libFLAC/include/private/crc.h
flac-1.2.1/src/libFLAC/include/private/fixed.h
flac-1.2.1/src/libFLAC/include/private/float.h
flac-1.2.1/src/libFLAC/include/private/format.h
flac-1.2.1/src/libFLAC/include/private/lpc.h
flac-1.2.1/src/libFLAC/include/private/md5.h
flac-1.2.1/src/libFLAC/include/private/memory.h
flac-1.2.1/src/libFLAC/include/private/metadata.h
flac-1.2.1/src/libFLAC/include/private/ogg_decoder_aspect.h
flac-1.2.1/src/libFLAC/include/private/ogg_encoder_aspect.h
flac-1.2.1/src/libFLAC/include/private/ogg_helper.h
flac-1.2.1/src/libFLAC/include/private/ogg_mapping.h
flac-1.2.1/src/libFLAC/include/private/stream_encoder_framing.h
flac-1.2.1/src/libFLAC/include/private/window.h
flac-1.2.1/src/libFLAC/include/protected/all.h
flac-1.2.1/src/libFLAC/include/protected/stream_decoder.h
flac-1.2.1/src/libFLAC/include/protected/stream_encoder.h
flac-1.2.1/src/libFLAC/lpc.c
flac-1.2.1/src/libFLAC/md5.c
flac-1.2.1/src/libFLAC/memory.c
flac-1.2.1/src/libFLAC/metadata_iterators.c
flac-1.2.1/src/libFLAC/metadata_object.c
flac-1.2.1/src/libFLAC/ogg_decoder_aspect.c
flac-1.2.1/src/libFLAC/ogg_encoder_aspect.c
flac-1.2.1/src/libFLAC/ogg_helper.c
flac-1.2.1/src/libFLAC/ogg_mapping.c
flac-1.2.1/src/libFLAC/stream_decoder.c
flac-1.2.1/src/libFLAC/stream_encoder.c
flac-1.2.1/src/libFLAC/stream_encoder_framing.c
flac-1.2.1/src/libFLAC/window.c
flac-1.2.1/src/libFLAC++/metadata.cpp
flac-1.2.1/src/libFLAC++/stream_decoder.cpp
flac-1.2.1/src/libFLAC++/stream_encoder.cpp
#flac-1.2.1/src/metaflac/main.c
flac-1.2.1/src/metaflac/operations.c
flac-1.2.1/src/metaflac/operations.h
flac-1.2.1/src/metaflac/operations_shorthand.h
flac-1.2.1/src/metaflac/operations_shorthand_cuesheet.c
flac-1.2.1/src/metaflac/operations_shorthand_picture.c
flac-1.2.1/src/metaflac/operations_shorthand_seektable.c
flac-1.2.1/src/metaflac/operations_shorthand_streaminfo.c
flac-1.2.1/src/metaflac/operations_shorthand_vorbiscomment.c
flac-1.2.1/src/metaflac/options.c
flac-1.2.1/src/metaflac/options.h
flac-1.2.1/src/metaflac/usage.c
flac-1.2.1/src/metaflac/usage.h
flac-1.2.1/src/metaflac/utils.c
flac-1.2.1/src/metaflac/utils.h
#flac-1.2.1/src/monkeys_audio_utilities/flac_mac/main.c
#flac-1.2.1/src/monkeys_audio_utilities/flac_ren/main.c
#flac-1.2.1/src/plugin_common/all.h
#flac-1.2.1/src/plugin_common/charset.c
#flac-1.2.1/src/plugin_common/charset.h
#flac-1.2.1/src/plugin_common/defs.h
#flac-1.2.1/src/plugin_common/dither.c
#flac-1.2.1/src/plugin_common/dither.h
#flac-1.2.1/src/plugin_common/replaygain.c
#flac-1.2.1/src/plugin_common/replaygain.h
#flac-1.2.1/src/plugin_common/tags.c
#flac-1.2.1/src/plugin_common/tags.h
#flac-1.2.1/src/plugin_winamp2/configure.c
#flac-1.2.1/src/plugin_winamp2/configure.h
#flac-1.2.1/src/plugin_winamp2/include/winamp2/in2.h
#flac-1.2.1/src/plugin_winamp2/include/winamp2/out.h
#flac-1.2.1/src/plugin_winamp2/infobox.c
#flac-1.2.1/src/plugin_winamp2/infobox.h
#flac-1.2.1/src/plugin_winamp2/in_flac.c
#flac-1.2.1/src/plugin_winamp2/playback.c
#flac-1.2.1/src/plugin_winamp2/playback.h
#flac-1.2.1/src/plugin_winamp2/resource.h
#flac-1.2.1/src/plugin_winamp2/tagz.cpp
#flac-1.2.1/src/plugin_winamp2/tagz.h
#flac-1.2.1/src/plugin_xmms/charset.c
#flac-1.2.1/src/plugin_xmms/charset.h
#flac-1.2.1/src/plugin_xmms/configure.c
#flac-1.2.1/src/plugin_xmms/configure.h
#flac-1.2.1/src/plugin_xmms/fileinfo.c
#flac-1.2.1/src/plugin_xmms/http.c
#flac-1.2.1/src/plugin_xmms/http.h
#flac-1.2.1/src/plugin_xmms/locale_hack.h
#flac-1.2.1/src/plugin_xmms/plugin.c
#flac-1.2.1/src/plugin_xmms/plugin.h
#flac-1.2.1/src/plugin_xmms/tag.c
#flac-1.2.1/src/plugin_xmms/tag.h
flac-1.2.1/src/share/getopt/getopt.c
flac-1.2.1/src/share/getopt/getopt1.c
flac-1.2.1/src/share/grabbag/cuesheet.c
flac-1.2.1/src/share/grabbag/file.c
flac-1.2.1/src/share/grabbag/picture.c
flac-1.2.1/src/share/grabbag/replaygain.c
flac-1.2.1/src/share/grabbag/seektable.c
flac-1.2.1/src/share/replaygain_analysis/replaygain_analysis.c
flac-1.2.1/src/share/replaygain_synthesis/include/private/fast_float_math_hack.h
flac-1.2.1/src/share/replaygain_synthesis/replaygain_synthesis.c
flac-1.2.1/src/share/utf8/charmaps.h
flac-1.2.1/src/share/utf8/charset.c
flac-1.2.1/src/share/utf8/charset.h
flac-1.2.1/src/share/utf8/charsetmap.h
#flac-1.2.1/src/share/utf8/charset_test.c
flac-1.2.1/src/share/utf8/iconvert.c
flac-1.2.1/src/share/utf8/iconvert.h
#flac-1.2.1/src/share/utf8/makemap.c
flac-1.2.1/src/share/utf8/utf8.c
#flac-1.2.1/src/test_grabbag/cuesheet/main.c
#flac-1.2.1/src/test_grabbag/picture/main.c
#flac-1.2.1/src/test_libFLAC/bitwriter.c
#flac-1.2.1/src/test_libFLAC/bitwriter.h
#flac-1.2.1/src/test_libFLAC/decoders.c
#flac-1.2.1/src/test_libFLAC/decoders.h
#flac-1.2.1/src/test_libFLAC/encoders.c
#flac-1.2.1/src/test_libFLAC/encoders.h
#flac-1.2.1/src/test_libFLAC/format.c
#flac-1.2.1/src/test_libFLAC/format.h
#flac-1.2.1/src/test_libFLAC/main.c
#flac-1.2.1/src/test_libFLAC/metadata.c
#flac-1.2.1/src/test_libFLAC/metadata.h
#flac-1.2.1/src/test_libFLAC/metadata_manip.c
#flac-1.2.1/src/test_libFLAC/metadata_object.c
#flac-1.2.1/src/test_libFLAC++/decoders.cpp
#flac-1.2.1/src/test_libFLAC++/decoders.h
#flac-1.2.1/src/test_libFLAC++/encoders.cpp
#flac-1.2.1/src/test_libFLAC++/encoders.h
#flac-1.2.1/src/test_libFLAC++/main.cpp
#flac-1.2.1/src/test_libFLAC++/metadata.cpp
#flac-1.2.1/src/test_libFLAC++/metadata.h
#flac-1.2.1/src/test_libFLAC++/metadata_manip.cpp
#flac-1.2.1/src/test_libFLAC++/metadata_object.cpp
#flac-1.2.1/src/test_libs_common/file_utils_flac.c
#flac-1.2.1/src/test_libs_common/metadata_utils.c
#flac-1.2.1/src/test_seeking/main.c
#flac-1.2.1/src/test_streams/main.c

#libsndfile-1.0.23/examples/generate.c
#libsndfile-1.0.23/examples/list_formats.c
#libsndfile-1.0.23/examples/make_sine.c
#libsndfile-1.0.23/examples/sfprocess.c
#libsndfile-1.0.23/examples/sndfile-to-text.c
libsndfile-1.0.23/programs/common.c
libsndfile-1.0.23/programs/common.h
#libsndfile-1.0.23/programs/sndfile-cmp.c
#libsndfile-1.0.23/programs/sndfile-concat.c
#libsndfile-1.0.23/programs/sndfile-convert.c
#libsndfile-1.0.23/programs/sndfile-deinterleave.c
#libsndfile-1.0.23/programs/sndfile-info.c
#libsndfile-1.0.23/programs/sndfile-interleave.c
#libsndfile-1.0.23/programs/sndfile-metadata-get.c
#libsndfile-1.0.23/programs/sndfile-metadata-set.c
#libsndfile-1.0.23/programs/sndfile-play-beos.cpp
#libsndfile-1.0.23/programs/sndfile-play.c
#libsndfile-1.0.23/programs/sndfile-salvage.c
libsndfile-1.0.23/regtest/checksum.c
libsndfile-1.0.23/regtest/database.c
libsndfile-1.0.23/regtest/regtest.h
#libsndfile-1.0.23/regtest/sndfile-regtest.c
libsndfile-1.0.23/src/aiff.c
libsndfile-1.0.23/src/alaw.c
libsndfile-1.0.23/src/au.c
libsndfile-1.0.23/src/audio_detect.c
libsndfile-1.0.23/src/avr.c
libsndfile-1.0.23/src/broadcast.c
libsndfile-1.0.23/src/caf.c
libsndfile-1.0.23/src/chanmap.c
libsndfile-1.0.23/src/chanmap.h
libsndfile-1.0.23/src/chunk.c
libsndfile-1.0.23/src/command.c
libsndfile-1.0.23/src/common.c
libsndfile-1.0.23/src/common.h
libsndfile-1.0.23/src/config.h
libsndfile-1.0.23/src/dither.c
libsndfile-1.0.23/src/double64.c
libsndfile-1.0.23/src/dwd.c
libsndfile-1.0.23/src/dwvw.c
libsndfile-1.0.23/src/file_io.c
libsndfile-1.0.23/src/flac.c
libsndfile-1.0.23/src/float32.c
libsndfile-1.0.23/src/G72x/g721.c
libsndfile-1.0.23/src/G72x/g723_16.c
libsndfile-1.0.23/src/G72x/g723_24.c
libsndfile-1.0.23/src/G72x/g723_40.c
libsndfile-1.0.23/src/G72x/g72x.c
libsndfile-1.0.23/src/G72x/g72x.h
libsndfile-1.0.23/src/G72x/g72x_priv.h
#libsndfile-1.0.23/src/G72x/g72x_test.c
libsndfile-1.0.23/src/g72x.c
libsndfile-1.0.23/src/GSM610/add.c
libsndfile-1.0.23/src/GSM610/code.c
libsndfile-1.0.23/src/GSM610/config.h
libsndfile-1.0.23/src/GSM610/decode.c
libsndfile-1.0.23/src/GSM610/gsm.h
libsndfile-1.0.23/src/GSM610/gsm610_priv.h
libsndfile-1.0.23/src/GSM610/gsm_create.c
libsndfile-1.0.23/src/GSM610/gsm_decode.c
libsndfile-1.0.23/src/GSM610/gsm_destroy.c
libsndfile-1.0.23/src/GSM610/gsm_encode.c
libsndfile-1.0.23/src/GSM610/gsm_option.c
libsndfile-1.0.23/src/GSM610/long_term.c
libsndfile-1.0.23/src/GSM610/lpc.c
libsndfile-1.0.23/src/GSM610/preprocess.c
libsndfile-1.0.23/src/GSM610/rpe.c
libsndfile-1.0.23/src/GSM610/short_term.c
libsndfile-1.0.23/src/GSM610/table.c
libsndfile-1.0.23/src/gsm610.c
libsndfile-1.0.23/src/htk.c
libsndfile-1.0.23/src/id3.c
libsndfile-1.0.23/src/ima_adpcm.c
libsndfile-1.0.23/src/ima_oki_adpcm.c
libsndfile-1.0.23/src/ima_oki_adpcm.h
libsndfile-1.0.23/src/interleave.c
libsndfile-1.0.23/src/ircam.c
libsndfile-1.0.23/src/macbinary3.c
libsndfile-1.0.23/src/macos.c
libsndfile-1.0.23/src/mat4.c
libsndfile-1.0.23/src/mat5.c
libsndfile-1.0.23/src/mpc2k.c
libsndfile-1.0.23/src/ms_adpcm.c
libsndfile-1.0.23/src/nist.c
libsndfile-1.0.23/src/ogg.c
libsndfile-1.0.23/src/paf.c
libsndfile-1.0.23/src/pcm.c
libsndfile-1.0.23/src/pvf.c
libsndfile-1.0.23/src/raw.c
libsndfile-1.0.23/src/rf64.c
libsndfile-1.0.23/src/rx2.c
libsndfile-1.0.23/src/sd2.c
libsndfile-1.0.23/src/sds.c
libsndfile-1.0.23/src/sfconfig.h
libsndfile-1.0.23/src/sfendian.h
libsndfile-1.0.23/src/sf_unistd.h
libsndfile-1.0.23/src/sndfile.c
libsndfile-1.0.23/src/sndfile.h
libsndfile-1.0.23/src/strings.c
libsndfile-1.0.23/src/svx.c
#libsndfile-1.0.23/src/test_audio_detect.c
#libsndfile-1.0.23/src/test_broadcast_var.c
#libsndfile-1.0.23/src/test_conversions.c
#libsndfile-1.0.23/src/test_endswap.c
#libsndfile-1.0.23/src/test_file_io.c
#libsndfile-1.0.23/src/test_float.c
#libsndfile-1.0.23/src/test_ima_oki_adpcm.c
#libsndfile-1.0.23/src/test_log_printf.c
#libsndfile-1.0.23/src/test_main.c
#libsndfile-1.0.23/src/test_main.h
#libsndfile-1.0.23/src/test_strncpy_crlf.c
libsndfile-1.0.23/src/txw.c
libsndfile-1.0.23/src/ulaw.c
libsndfile-1.0.23/src/voc.c
libsndfile-1.0.23/src/vox_adpcm.c
libsndfile-1.0.23/src/w64.c
libsndfile-1.0.23/src/wav.c
libsndfile-1.0.23/src/wav_w64.c
libsndfile-1.0.23/src/wav_w64.h
libsndfile-1.0.23/src/windows.c
libsndfile-1.0.23/src/wve.c
libsndfile-1.0.23/src/xi.c
#libsndfile-1.0.23/tests/aiff_rw_test.c
#libsndfile-1.0.23/tests/alaw_test.c
#libsndfile-1.0.23/tests/benchmark.c
#libsndfile-1.0.23/tests/checksum_test.c
#libsndfile-1.0.23/tests/command_test.c
#libsndfile-1.0.23/tests/dft_cmp.c
#libsndfile-1.0.23/tests/dft_cmp.h
#libsndfile-1.0.23/tests/dither_test.c
#libsndfile-1.0.23/tests/dwvw_test.c
#libsndfile-1.0.23/tests/error_test.c
#libsndfile-1.0.23/tests/external_libs_test.c
#libsndfile-1.0.23/tests/fix_this.c
#libsndfile-1.0.23/tests/floating_point_test.c
#libsndfile-1.0.23/tests/generate.c
#libsndfile-1.0.23/tests/generate.h
#libsndfile-1.0.23/tests/headerless_test.c
#libsndfile-1.0.23/tests/header_test.c
#libsndfile-1.0.23/tests/largefile_test.c
#libsndfile-1.0.23/tests/locale_test.c
#libsndfile-1.0.23/tests/lossy_comp_test.c
#libsndfile-1.0.23/tests/misc_test.c
#libsndfile-1.0.23/tests/multi_file_test.c
#libsndfile-1.0.23/tests/ogg_test.c
#libsndfile-1.0.23/tests/pcm_test.c
#libsndfile-1.0.23/tests/peak_chunk_test.c
#libsndfile-1.0.23/tests/pipe_test.c
#libsndfile-1.0.23/tests/raw_test.c
#libsndfile-1.0.23/tests/rdwr_test.c
#libsndfile-1.0.23/tests/scale_clip_test.c
#libsndfile-1.0.23/tests/sfversion.c
#libsndfile-1.0.23/tests/stdin_test.c
#libsndfile-1.0.23/tests/stdio_test.c
#libsndfile-1.0.23/tests/stdout_test.c
#libsndfile-1.0.23/tests/string_test.c
#libsndfile-1.0.23/tests/ulaw_test.c
#libsndfile-1.0.23/tests/utils.c
#libsndfile-1.0.23/tests/utils.h
#libsndfile-1.0.23/tests/virtual_io_test.c
#libsndfile-1.0.23/tests/vorbis_test.c
#libsndfile-1.0.23/tests/win32_ordinal_test.c
#libsndfile-1.0.23/tests/win32_test.c
#libsndfile-1.0.23/tests/write_read_test.c
#libsndfile-1.0.23/Win32/testprog.c

libjpeg/cderror.h
libjpeg/jcapimin.c
libjpeg/jcapistd.c
libjpeg/jccoefct.c
libjpeg/jccolor.c
libjpeg/jcdctmgr.c
libjpeg/jchuff.c
libjpeg/jchuff.h
libjpeg/jcinit.c
libjpeg/jcmainct.c
libjpeg/jcmarker.c
libjpeg/jcmaster.c
libjpeg/jcomapi.c
libjpeg/jconfig.h
libjpeg/jcparam.c
libjpeg/jcphuff.c
libjpeg/jcprepct.c
libjpeg/jcsample.c
libjpeg/jctrans.c
libjpeg/jdapimin.c
libjpeg/jdapistd.c
libjpeg/jdatadst.c
libjpeg/jdatasrc.c
libjpeg/jdcoefct.c
libjpeg/jdcolor.c
libjpeg/jdct.h
libjpeg/jddctmgr.c
libjpeg/jdhuff.c
libjpeg/jdhuff.h
libjpeg/jdinput.c
libjpeg/jdmainct.c
libjpeg/jdmarker.c
libjpeg/jdmaster.c
libjpeg/jdmerge.c
libjpeg/jdphuff.c
libjpeg/jdpostct.c
libjpeg/jdsample.c
libjpeg/jdtrans.c
libjpeg/jerror.c
libjpeg/jerror.h
libjpeg/jfdctflt.c
libjpeg/jfdctfst.c
libjpeg/jfdctint.c
libjpeg/jidctflt.c
libjpeg/jidctfst.c
libjpeg/jidctint.c
libjpeg/jidctred.c
libjpeg/jinclude.h
libjpeg/jmemmgr.c
libjpeg/jmemnobs.c
libjpeg/jmemsys.h
libjpeg/jmorecfg.h
libjpeg/jpegint.h
libjpeg/jpeglib.h
libjpeg/jquant1.c
libjpeg/jquant2.c
libjpeg/jutils.c
libjpeg/jversion.h

GLEW/GL/glew.c
GLEW/GL/glew.h
GLEW/GL/glxew.h
GLEW/GL/wglew.h

SFML/include/SFML/Audio/Listener.hpp
SFML/include/SFML/Audio/Music.hpp
SFML/include/SFML/Audio/Sound.hpp
SFML/include/SFML/Audio/SoundBuffer.hpp
SFML/include/SFML/Audio/SoundBufferRecorder.hpp
SFML/include/SFML/Audio/SoundRecorder.hpp
SFML/include/SFML/Audio/SoundSource.hpp
SFML/include/SFML/Audio/SoundStream.hpp
SFML/include/SFML/Audio.hpp
SFML/include/SFML/Config.hpp
SFML/include/SFML/Graphics/Color.hpp
SFML/include/SFML/Graphics/Drawable.hpp
SFML/include/SFML/Graphics/Font.hpp
SFML/include/SFML/Graphics/Glyph.hpp
SFML/include/SFML/Graphics/Image.hpp
SFML/include/SFML/Graphics/Matrix3.hpp
SFML/include/SFML/Graphics/Rect.hpp
SFML/include/SFML/Graphics/Renderer.hpp
SFML/include/SFML/Graphics/RenderImage.hpp
SFML/include/SFML/Graphics/RenderTarget.hpp
SFML/include/SFML/Graphics/RenderWindow.hpp
SFML/include/SFML/Graphics/Shader.hpp
SFML/include/SFML/Graphics/Shape.hpp
SFML/include/SFML/Graphics/Sprite.hpp
SFML/include/SFML/Graphics/Text.hpp
SFML/include/SFML/Graphics/View.hpp
SFML/include/SFML/Graphics.hpp
SFML/include/SFML/Network/Ftp.hpp
SFML/include/SFML/Network/Http.hpp
SFML/include/SFML/Network/IpAddress.hpp
SFML/include/SFML/Network/Packet.hpp
SFML/include/SFML/Network/Socket.hpp
SFML/include/SFML/Network/SocketHandle.hpp
SFML/include/SFML/Network/SocketSelector.hpp
SFML/include/SFML/Network/TcpListener.hpp
SFML/include/SFML/Network/TcpSocket.hpp
SFML/include/SFML/Network/UdpSocket.hpp
SFML/include/SFML/Network.hpp
SFML/include/SFML/OpenGL.hpp
SFML/include/SFML/System/Clock.hpp
SFML/include/SFML/System/Err.hpp
SFML/include/SFML/System/Lock.hpp
SFML/include/SFML/System/Mutex.hpp
SFML/include/SFML/System/NonCopyable.hpp
SFML/include/SFML/System/Randomizer.hpp
SFML/include/SFML/System/Resource.hpp
SFML/include/SFML/System/Sleep.hpp
SFML/include/SFML/System/String.hpp
SFML/include/SFML/System/Thread.hpp
SFML/include/SFML/System/ThreadLocal.hpp
SFML/include/SFML/System/ThreadLocalPtr.hpp
SFML/include/SFML/System/Utf.hpp
SFML/include/SFML/System/Vector2.hpp
SFML/include/SFML/System/Vector3.hpp
SFML/include/SFML/System.hpp
SFML/include/SFML/Window/Context.hpp
SFML/include/SFML/Window/ContextSettings.hpp
SFML/include/SFML/Window/Event.hpp
SFML/include/SFML/Window/Input.hpp
SFML/include/SFML/Window/VideoMode.hpp
SFML/include/SFML/Window/Window.hpp
SFML/include/SFML/Window/WindowHandle.hpp
SFML/include/SFML/Window/WindowStyle.hpp
SFML/include/SFML/Window.hpp

SFML/src/SFML/Audio/ALCheck.cpp
SFML/src/SFML/Audio/ALCheck.hpp
SFML/src/SFML/Audio/AudioDevice.cpp
SFML/src/SFML/Audio/AudioDevice.hpp
SFML/src/SFML/Audio/Listener.cpp
SFML/src/SFML/Audio/Music.cpp
SFML/src/SFML/Audio/Sound.cpp
SFML/src/SFML/Audio/SoundBuffer.cpp
SFML/src/SFML/Audio/SoundBufferRecorder.cpp
SFML/src/SFML/Audio/SoundFile.cpp
SFML/src/SFML/Audio/SoundFile.hpp
SFML/src/SFML/Audio/SoundRecorder.cpp
SFML/src/SFML/Audio/SoundSource.cpp
SFML/src/SFML/Audio/SoundStream.cpp
SFML/src/SFML/Graphics/Arial.hpp
SFML/src/SFML/Graphics/Color.cpp
SFML/src/SFML/Graphics/Drawable.cpp
SFML/src/SFML/Graphics/Font.cpp
SFML/src/SFML/Graphics/GLCheck.cpp
SFML/src/SFML/Graphics/GLCheck.hpp
SFML/src/SFML/Graphics/Image.cpp
SFML/src/SFML/Graphics/ImageLoader.cpp
SFML/src/SFML/Graphics/ImageLoader.hpp
SFML/src/SFML/Graphics/Matrix3.cpp
SFML/src/SFML/Graphics/Renderer.cpp
SFML/src/SFML/Graphics/RenderImage.cpp
SFML/src/SFML/Graphics/RenderImageImpl.cpp
SFML/src/SFML/Graphics/RenderImageImpl.hpp
SFML/src/SFML/Graphics/RenderImageImplFBO.cpp
SFML/src/SFML/Graphics/RenderImageImplFBO.hpp
SFML/src/SFML/Graphics/RenderImageImplPBuffer.hpp
SFML/src/SFML/Graphics/RenderTarget.cpp
SFML/src/SFML/Graphics/RenderWindow.cpp
SFML/src/SFML/Graphics/Shader.cpp
SFML/src/SFML/Graphics/Shape.cpp
SFML/src/SFML/Graphics/Sprite.cpp
SFML/src/SFML/Graphics/stb_image/stb_image.h
SFML/src/SFML/Graphics/stb_image/stb_image_write.h
SFML/src/SFML/Graphics/Text.cpp
SFML/src/SFML/Graphics/View.cpp
SFML/src/SFML/Main/SFML_Main.cpp
SFML/src/SFML/Network/Ftp.cpp
SFML/src/SFML/Network/Http.cpp
SFML/src/SFML/Network/IpAddress.cpp
SFML/src/SFML/Network/Packet.cpp
SFML/src/SFML/Network/Socket.cpp
SFML/src/SFML/Network/SocketImpl.hpp
SFML/src/SFML/Network/SocketSelector.cpp
SFML/src/SFML/Network/TcpListener.cpp
SFML/src/SFML/Network/TcpSocket.cpp
SFML/src/SFML/Network/UdpSocket.cpp
SFML/src/SFML/System/Clock.cpp
SFML/src/SFML/System/Err.cpp
SFML/src/SFML/System/Lock.cpp
SFML/src/SFML/System/Mutex.cpp
SFML/src/SFML/System/Platform.hpp
SFML/src/SFML/System/Randomizer.cpp
SFML/src/SFML/System/Sleep.cpp
SFML/src/SFML/System/String.cpp
SFML/src/SFML/System/Thread.cpp
SFML/src/SFML/System/ThreadLocal.cpp
SFML/src/SFML/System/Utf.cpp
SFML/src/SFML/Window/Context.cpp
SFML/src/SFML/Window/GlContext.cpp
SFML/src/SFML/Window/GlContext.hpp
SFML/src/SFML/Window/glext/glext.h
SFML/src/SFML/Window/glext/glxext.h
SFML/src/SFML/Window/glext/wglext.h
SFML/src/SFML/Window/Input.cpp
SFML/src/SFML/Window/Joystick.hpp
SFML/src/SFML/Window/VideoMode.cpp
SFML/src/SFML/Window/VideoModeImpl.hpp
SFML/src/SFML/Window/Window.cpp
SFML/src/SFML/Window/WindowImpl.cpp
SFML/src/SFML/Window/WindowImpl.hpp
)
SET_TARGET_PROPERTIES(SFML PROPERTIES DEBUG_POSTFIX _d)

ADD_LIBRARY(
	Spark
	STATIC

SPARK_1_05_04/src/Core/SPK_DEF.cpp
SPARK_1_05_04/src/Core/SPK_Vector3D.cpp
SPARK_1_05_04/src/Core/SPK_Registerable.cpp
SPARK_1_05_04/src/Core/SPK_Transformable.cpp
SPARK_1_05_04/src/Core/SPK_BufferHandler.cpp
SPARK_1_05_04/src/Core/SPK_Renderer.cpp
SPARK_1_05_04/src/Core/SPK_System.cpp
SPARK_1_05_04/src/Core/SPK_Particle.cpp
SPARK_1_05_04/src/Core/SPK_Zone.cpp
SPARK_1_05_04/src/Core/SPK_Interpolator.cpp
SPARK_1_05_04/src/Core/SPK_Model.cpp
SPARK_1_05_04/src/Core/SPK_Emitter.cpp
SPARK_1_05_04/src/Core/SPK_Modifier.cpp
SPARK_1_05_04/src/Core/SPK_Group.cpp
SPARK_1_05_04/src/Core/SPK_Factory.cpp

SPARK_1_05_04/src/Extensions/Zones/SPK_AABox.cpp
SPARK_1_05_04/src/Extensions/Zones/SPK_Point.cpp
SPARK_1_05_04/src/Extensions/Zones/SPK_Sphere.cpp
SPARK_1_05_04/src/Extensions/Zones/SPK_Plane.cpp
SPARK_1_05_04/src/Extensions/Zones/SPK_Line.cpp
SPARK_1_05_04/src/Extensions/Zones/SPK_Ring.cpp

SPARK_1_05_04/src/Extensions/Emitters/SPK_StraightEmitter.cpp
SPARK_1_05_04/src/Extensions/Emitters/SPK_SphericEmitter.cpp
SPARK_1_05_04/src/Extensions/Emitters/SPK_NormalEmitter.cpp
SPARK_1_05_04/src/Extensions/Emitters/SPK_RandomEmitter.cpp

SPARK_1_05_04/src/Extensions/Modifiers/SPK_Obstacle.cpp
SPARK_1_05_04/src/Extensions/Modifiers/SPK_Destroyer.cpp
SPARK_1_05_04/src/Extensions/Modifiers/SPK_PointMass.cpp
SPARK_1_05_04/src/Extensions/Modifiers/SPK_ModifierGroup.cpp
SPARK_1_05_04/src/Extensions/Modifiers/SPK_LinearForce.cpp
SPARK_1_05_04/src/Extensions/Modifiers/SPK_Collision.cpp
SPARK_1_05_04/src/Extensions/Modifiers/SPK_Vortex.cpp

SPARK_1_05_04/src/Extensions/Renderers/SPK_QuadRendererInterface.cpp
SPARK_1_05_04/src/Extensions/Renderers/SPK_Oriented3DRendererInterface.cpp

#SPARK_1_05_04/src/RenderingAPIs/OpenGL/SPK_GLExtHandler.cpp
#SPARK_1_05_04/src/RenderingAPIs/OpenGL/SPK_GLRenderer.cpp
#SPARK_1_05_04/src/RenderingAPIs/OpenGL/SPK_GLLineRenderer.cpp
#SPARK_1_05_04/src/RenderingAPIs/OpenGL/SPK_GLPointRenderer.cpp
#SPARK_1_05_04/src/RenderingAPIs/OpenGL/SPK_GLQuadRenderer.cpp
#SPARK_1_05_04/src/RenderingAPIs/OpenGL/SPK_GLLineTrailRenderer.cpp

SPARK_1_05_04/src/RenderingAPIs/SFML/SPK_SFMLDrawableRenderer.cpp
SPARK_1_05_04/src/RenderingAPIs/SFML/SPK_SFMLLineRenderer.cpp
SPARK_1_05_04/src/RenderingAPIs/SFML/SPK_SFMLPointRenderer.cpp
SPARK_1_05_04/src/RenderingAPIs/SFML/SPK_SFMLQuadRenderer.cpp
SPARK_1_05_04/src/RenderingAPIs/SFML/SPK_SFMLRenderer.cpp
SPARK_1_05_04/src/RenderingAPIs/SFML/SPK_SFMLSystem.cpp

#SPARK_1_05_04/demos/src/ExplosionDemo.cpp
)
SET_TARGET_PROPERTIES(Spark PROPERTIES DEBUG_POSTFIX _d)

ADD_LIBRARY(
	miniupnpc
	STATIC

miniupnpc-1.4.20100609/bsdqueue.h
miniupnpc-1.4.20100609/connecthostport.c
miniupnpc-1.4.20100609/connecthostport.h
miniupnpc-1.4.20100609/declspec.h
miniupnpc-1.4.20100609/igd_desc_parse.c
miniupnpc-1.4.20100609/igd_desc_parse.h
miniupnpc-1.4.20100609/minisoap.c
miniupnpc-1.4.20100609/minisoap.h
miniupnpc-1.4.20100609/minissdpc.c
miniupnpc-1.4.20100609/minissdpc.h
miniupnpc-1.4.20100609/miniupnpc.c
miniupnpc-1.4.20100609/miniupnpc.h
miniupnpc-1.4.20100609/miniupnpcstrings.h
miniupnpc-1.4.20100609/miniwget.c
miniupnpc-1.4.20100609/miniwget.h
miniupnpc-1.4.20100609/minixml.c
miniupnpc-1.4.20100609/minixml.h
miniupnpc-1.4.20100609/upnpcommands.c
miniupnpc-1.4.20100609/upnpcommands.h
miniupnpc-1.4.20100609/upnperrors.c
miniupnpc-1.4.20100609/upnperrors.h
miniupnpc-1.4.20100609/upnpreplyparse.c
miniupnpc-1.4.20100609/upnpreplyparse.h


miniupnpc-1.4.20100609/upnpc.c
)
SET_TARGET_PROPERTIES(miniupnpc PROPERTIES DEBUG_POSTFIX _d)

ADD_LIBRARY(
    jsoncpp
    STATIC
    
    jsoncpp/src/lib_json/json_reader.cpp
    jsoncpp/src/lib_json/json_writer.cpp
    jsoncpp/src/lib_json/json_value.cpp
)
SET_TARGET_PROPERTIES(jsoncpp PROPERTIES DEBUG_POSTFIX _d)

ADD_LIBRARY(
    zlib
    STATIC
    
zlib/adler32.c
zlib/compress.c
zlib/crc32.c
zlib/crc32.h
zlib/deflate.c
zlib/deflate.h
zlib/gzclose.c
zlib/gzguts.h
zlib/gzlib.c
zlib/gzread.c
zlib/gzwrite.c
zlib/infback.c
zlib/inffast.c
zlib/inffast.h
zlib/inffixed.h
zlib/inflate.c
zlib/inflate.h
zlib/inftrees.c
zlib/inftrees.h
zlib/trees.c
zlib/trees.h
zlib/uncompr.c
zlib/zconf.h
zlib/zlib.h
zlib/zutil.c
zlib/zutil.h
)
SET_TARGET_PROPERTIES(zlib PROPERTIES DEBUG_POSTFIX _d)

ADD_EXECUTABLE(
	HyperBike
	MACOSX_BUNDLE

./include/app.h
./include/gameobject.h
./include/precomp.h
./include/tankvehicle.h
./include/world.h
./include/JHZ_Render.h
./include/ConnectionManager.h
./include/Profile.h
./include/PostProcessing.h

./src/app.cpp
./src/precomp.cpp
./src/tankvehicle.cpp
./src/world.cpp
./src/JHZ_Render.cpp
./src/ConnectionManager.cpp
./src/Profile.cpp
./src/PostProcessing.cpp

)

IF(NOT MINGW AND NOT APPLE)
use_precompiled_header(
	HyperBike 
	"${CMAKE_CURRENT_SOURCE_DIR}/include/precomp.h"
	"${CMAKE_CURRENT_SOURCE_DIR}/src/precomp.cpp"
	)
ENDIF()

SET_TARGET_PROPERTIES(HyperBike PROPERTIES DEBUG_POSTFIX _d)

IF(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBike
    
    general
    Box2D

    debug
    Spark_d

    optimized
    Spark

    debug
    GUIChan_d

    optimized
    GUIChan

    debug
    SFML_d
    optimized
    SFML

    debug
    FTGL_d

    optimized
    FTGL

    general
    /opt/homebrew/opt/freetype/lib/libfreetype.dylib
    
    debug
    miniupnpc_d

    optimized
    miniupnpc
    
    debug
    jsoncpp_d
    
    optimized
    jsoncpp
    
    general
    z

    debug
    ${RAKNET_LIB_NAME_DEBUG}

    optimized
    ${RAKNET_LIB_NAME_RELEASE}
    
    general
    boost_thread

    general
    boost_filesystem

    general
    "-framework IOKit"

    general
    "-ObjC"
)
ELSE(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBike
    
    general
    Box2D

    debug
    Spark_d

    optimized
    Spark

    debug
    GUIChan_d

    optimized
    GUIChan

    debug
    SFML_d
    optimized
    SFML

    debug
    FTGL_d

    optimized
    FTGL

    debug
    FreeType_d

    optimized
    FreeType
    
   debug
    miniupnpc_d

    optimized
    miniupnpc
    
    debug
    jsoncpp_d
    
    optimized
    jsoncpp
    
    debug
    zlib_d
    
    optimized
    zlib

    debug
    ${RAKNET_LIB_NAME_DEBUG}

    optimized
    ${RAKNET_LIB_NAME_RELEASE}
    
	debug
	${BOOST_LIB_PREFIX_NAME}boost_thread-${BOOST_LIB_EXT_NAME_DEBUG}

	optimized
	${BOOST_LIB_PREFIX_NAME}boost_thread-${BOOST_LIB_EXT_NAME_RELEASE}

	debug
	${BOOST_LIB_PREFIX_NAME}boost_filesystem-${BOOST_LIB_EXT_NAME_DEBUG}

	optimized
	${BOOST_LIB_PREFIX_NAME}boost_filesystem-${BOOST_LIB_EXT_NAME_RELEASE}

	debug
	${BOOST_LIB_PREFIX_NAME}boost_system-${BOOST_LIB_EXT_NAME_DEBUG}

	optimized
	${BOOST_LIB_PREFIX_NAME}boost_system-${BOOST_LIB_EXT_NAME_RELEASE}
)
ENDIF(APPLE)

IF(MINGW)
TARGET_LINK_LIBRARIES(
    HyperBike

    debug
    OpenAL32_d
    
    optimized
    OpenAL32
    
    general
    dsound
    
    general
    ole32
    
    general
    winmm
    
    general
    glu32

    general
    opengl32

    general
    ws2_32

    general
    IPHlpApi
)
ELSE(MINGW)
IF(MSVC)
TARGET_LINK_LIBRARIES(
    HyperBike

    debug
    OpenAL32_d
    
    optimized
    OpenAL32
    
    general
    dsound
    
    general
    ole32
    
    general
    winmm
    
    general
    glu32

    general
    opengl32

    general
    ws2_32

    general
    IPHlpApi
)
ELSE(MSVC)
    IF(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBike
 
    general
    "-framework CoreAudio"   

    general
    "-framework OpenGL"   

    general
    "-framework CoreFoundation"   

    general
    "-framework ApplicationServices"   

    general
    "-framework Cocoa"   

    general
    "-framework OpenAL"
)
    ELSE(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBike
    
    debug
    openal
    
    optimized
    openal
    
    general
    asound

    general
    Xrandr
    
    general
    GLU
    
    general
    GL
    
    general
    pthread
    
    general
    c
)
    ENDIF(APPLE)
ENDIF(MSVC)

ADD_EXECUTABLE(
	HyperBikeMasterServer

	./include/MasterServer.h

	./src/MasterServer.cpp
)

SET_TARGET_PROPERTIES(HyperBikeMasterServer PROPERTIES DEBUG_POSTFIX _d)

IF(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBikeMasterServer
    
    debug
    ${RAKNET_LIB_NAME_DEBUG}

    optimized
    ${RAKNET_LIB_NAME_RELEASE}

    general
    boost_thread

    general
    boost_filesystem
)
ELSE(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBikeMasterServer
    
    debug
    ${RAKNET_LIB_NAME_DEBUG}

    optimized
    ${RAKNET_LIB_NAME_RELEASE}

	debug
	${BOOST_LIB_PREFIX_NAME}boost_thread-${BOOST_LIB_EXT_NAME_DEBUG}

	optimized
	${BOOST_LIB_PREFIX_NAME}boost_thread-${BOOST_LIB_EXT_NAME_RELEASE}

	debug
	${BOOST_LIB_PREFIX_NAME}boost_filesystem-${BOOST_LIB_EXT_NAME_DEBUG}

	optimized
	${BOOST_LIB_PREFIX_NAME}boost_filesystem-${BOOST_LIB_EXT_NAME_RELEASE}

	debug
	${BOOST_LIB_PREFIX_NAME}boost_system-${BOOST_LIB_EXT_NAME_DEBUG}

	optimized
	${BOOST_LIB_PREFIX_NAME}boost_system-${BOOST_LIB_EXT_NAME_RELEASE}
)
ENDIF(APPLE)

IF(MSVC)
TARGET_LINK_LIBRARIES(
    HyperBikeMasterServer

    general
    ws2_32
)
ELSE(MSVC)
    IF(APPLE)
    ELSE(APPLE)
TARGET_LINK_LIBRARIES(
    HyperBikeMasterServer
    
    general
    pthread

    general
    c
)
    ENDIF(APPLE)
ENDIF(MSVC)
ENDIF(MINGW)

