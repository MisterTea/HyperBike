////////////////////////////////////////////////////////////
//
// SFML - Simple and Fast Multimedia Library
// Copyright (C) 2007-2009 Laurent Gomila (laurent.gom@gmail.com)
//
// This software is provided 'as-is', without any express or implied warranty.
// In no event will the authors be held liable for any damages arising from the use of this software.
//
// Permission is granted to anyone to use this software for any purpose,
// including commercial applications, and to alter it and redistribute it freely,
// subject to the following restrictions:
//
// 1. The origin of this software must not be misrepresented;
//    you must not claim that you wrote the original software.
//    If you use this software in a product, an acknowledgment
//    in the product documentation would be appreciated but is not required.
//
// 2. Altered source versions must be plainly marked as such,
//    and must not be misrepresented as being the original software.
//
// 3. This notice may not be removed or altered from any source distribution.
//
////////////////////////////////////////////////////////////

#ifndef SFML_AGLCONTEXT_HPP
#define SFML_AGLCONTEXT_HPP

////////////////////////////////////////////////////////////
// Headers
////////////////////////////////////////////////////////////
#include <SFML/Window/GlContext.hpp>

#ifdef __OBJC__
@class NSOpenGLView;
typedef NSOpenGLView* NSOpenGLViewRef;

@class NSOpenGLContext;
typedef NSOpenGLContext* NSOpenGLContextRef;

@class NSView;
typedef NSView* NSViewRef;

@class NSAutoreleasePool;
typedef NSAutoreleasePool* NSAutoreleasePoolRef;
#else
typedef void* NSOpenGLViewRef;
typedef void* NSOpenGLContextRef;
typedef void* NSViewRef;
typedef void* NSAutoreleasePoolRef;
#endif


namespace sf
{
	namespace priv
	{
		////////////////////////////////////////////////////////////
		/// \brief OSX (Cocoa) implementation of OpenGL contexts
		///
		////////////////////////////////////////////////////////////
		class SFContext : public GlContext {
		public:
			////////////////////////////////////////////////////////////
			/// \brief Create a new context, not associated to a window
			///
			/// \param shared Context to share the new one with (can be NULL)
			///
			////////////////////////////////////////////////////////////
			SFContext(SFContext* shared);
			
			////////////////////////////////////////////////////////////
			/// \brief Create a new context attached to a window
			///
			/// \param shared       Context to share the new one with (can be NULL)
			/// \param owner        Pointer to the owner window
			/// \param bitsPerPixel Pixel depth (in bits per pixel)
			/// \param settings     Creation parameters
			///
			////////////////////////////////////////////////////////////
			SFContext(SFContext* shared, const WindowImpl* owner, unsigned int bitsPerPixel, 
					  const ContextSettings& settings);
			
			////////////////////////////////////////////////////////////
			/// \brief Destructor
			///
			////////////////////////////////////////////////////////////
			~SFContext();
			
			////////////////////////////////////////////////////////////
			/// \brief Activate the context as the current target
			///        for rendering
			///
			/// \return True on success, false if any error happened
			///
			////////////////////////////////////////////////////////////
			virtual bool MakeCurrent();
			
			////////////////////////////////////////////////////////////
			/// \brief Display what has been rendered to the context so far
			///
			////////////////////////////////////////////////////////////
			virtual void Display();
			
			////////////////////////////////////////////////////////////
			/// \brief Enable or disable vertical synchronization
			///
			/// Activating vertical synchronization will limit the number
			/// of frames displayed to the refresh rate of the monitor.
			/// This can avoid some visual artifacts, and limit the framerate
			/// to a good value (but not constant across different computers).
			///
			/// \param enabled : True to enable v-sync, false to deactivate
			///
			////////////////////////////////////////////////////////////
			virtual void UseVerticalSync(bool enabled);
			
		private:
			////////////////////////////////////////////////////////////
			/// \brief Create the context
			/// \note Must only be called from Ctor.
			///
			/// \param shared       Context to share the new one with (can be NULL)
			/// \param settings     Creation parameters
			///
			////////////////////////////////////////////////////////////
			void CreateContext(SFContext* shared, const ContextSettings& settings,
							   unsigned int bitsPerPixel);
			
			////////////////////////////////////////////////////////////
			// Member data
			////////////////////////////////////////////////////////////
			NSOpenGLContextRef myContext;	///< OpenGL context
			NSOpenGLViewRef myView;			///< OpenGL display
			
			NSAutoreleasePoolRef myPool;
		};
		
	} // namespace priv
	
} // namespace sf

#endif // SFML_AGLCONTEXT_HPP
