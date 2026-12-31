
#include <SFML/Window/OSX/SFContext.hpp>
#include <SFML/Window/OSX/WindowImplCocoa.hpp>
#include <SFML/System/Err.hpp>
#include <SFML/OpenGL.hpp>
#include <vector>
#import <Cocoa/Cocoa.h>

/*
 * TO DEBATE :
 * ===========
 * 
 * [1] (2010_07)	should AA-related NSOpenGLPixelFormatAttribute not be in the array 
 *					if AA is not enable (settings.AntialiasingLevel == 0) ?
 *					=> will not be present in attributs array if 0.
 *
 * [2] (2010_07)	how many buffer should be used for AA ?
 *					=> «1» was choosen.
 *
 * [3] (2010_07)	Major and MinorVersion can not be specified to NSOpenGLContext.
 *					AGL allow only to get these versions not to set them. What should we do ?
 *					=> Nothing right now 'cause OGL 3 isn't available on mac os x.
 */

namespace sf {
	namespace priv {
		SFContext::SFContext(SFContext* shared) {
			myPool = [[NSAutoreleasePool alloc] init];
			
			// Create a dummy view
			myView = [[NSOpenGLView alloc] initWithFrame:NSMakeRect(0, 0, 0, 0)];
			
			// Create the context
			CreateContext(shared, ContextSettings(0, 0, 0), 0);
			
			// Activate the context
			SetActive(true);
		}
		
		SFContext::SFContext(SFContext* shared, const WindowImpl* owner, unsigned int bitsPerPixel, 
							 const ContextSettings& settings) {
			myPool = [[NSAutoreleasePool alloc] init];
			
			WindowImplCocoa const * ownerCocoa = static_cast<WindowImplCocoa const *>(owner);
			myView = [ownerCocoa->GetOGLView() retain];
			//[[myView window] setDepthLimit:bitsPerPixel];
			
			CreateContext(shared, settings, bitsPerPixel);

			// Activate the context
			SetActive(true);
		}
		
		SFContext::~SFContext() {
			[myView release];
			[myContext release];
			[myPool release];
		}
		
		bool SFContext::MakeCurrent() {
			[[myView openGLContext] makeCurrentContext];
			return myView != nil;
		}
		
		void SFContext::Display() {
			if (myView != nil && [myView window] != nil && [myContext view] != myView) {
				[myContext setView:myView];
				[myContext update];
			}
			[myContext flushBuffer];
		}
		
		void SFContext::UseVerticalSync(bool enabled) {
			GLint swapInterval = enabled ? 1 : 0;
			[[myView openGLContext] setValues:&swapInterval forParameter:NSOpenGLCPSwapInterval];
		}
		
		void SFContext::CreateContext(SFContext* shared, const ContextSettings& settings, 
									  unsigned int bitsPerPixel) {
			// Save the creation settings
			mySettings = settings;
			
			// Choose the attributs of OGL context.
			std::vector<NSOpenGLPixelFormatAttribute> attrs;
			attrs.reserve(20); // max attributs (estimation).
			
			// These casts are safe. C++ is much more stric than Obj-C.
			
			attrs.push_back(NSOpenGLPFAClosestPolicy);
			
			attrs.push_back(NSOpenGLPFADoubleBuffer);
			
			attrs.push_back(NSOpenGLPFAAlphaSize);
			attrs.push_back((NSOpenGLPixelFormatAttribute)8);
			
			attrs.push_back(NSOpenGLPFADepthSize);
			attrs.push_back((NSOpenGLPixelFormatAttribute)16);
			
			attrs.push_back(NSOpenGLPFAStencilSize);
			attrs.push_back((NSOpenGLPixelFormatAttribute)8);
			
			attrs.push_back((NSOpenGLPixelFormatAttribute)0); // end of array
			
			/*
			
			// Choose the attributs of OGL context.
			std::vector<NSOpenGLPixelFormatAttribute> attrs;
			attrs.reserve(20); // max attributs (estimation).
			
			// These casts are safe. C++ is much more stric than Obj-C.
			
			attrs.push_back(NSOpenGLPFAClosestPolicy);
			
			attrs.push_back(NSOpenGLPFADoubleBuffer);
			
			if (bitsPerPixel > 24) {
				attrs.push_back(NSOpenGLPFAAlphaSize);
				attrs.push_back((NSOpenGLPixelFormatAttribute)8);
			}
			
			attrs.push_back(NSOpenGLPFADepthSize);
			attrs.push_back((NSOpenGLPixelFormatAttribute)settings.DepthBits);
			
			attrs.push_back(NSOpenGLPFAStencilSize);
			attrs.push_back((NSOpenGLPixelFormatAttribute)settings.StencilBits);
			
			if (settings.AntialiasingLevel > 0) { // [1]
				attrs.push_back(NSOpenGLPFAMultisample);
				
				attrs.push_back(NSOpenGLPFASampleBuffers);
				attrs.push_back((NSOpenGLPixelFormatAttribute)1); // [2]
				
				attrs.push_back(NSOpenGLPFASamples);
				attrs.push_back((NSOpenGLPixelFormatAttribute)settings.AntialiasingLevel);
			}
			
			attrs.push_back((NSOpenGLPixelFormatAttribute)0); // end of array
			
			//*/
			
			// Don't insert anything else from here : it would not be taken in consideration.
			
			NSOpenGLPixelFormat* pixFmt = [[NSOpenGLPixelFormat alloc] initWithAttributes:&attrs[0]];
			
			if(pixFmt == nil) {
				sf::Err() << "Error. Unable to find a suitable pixel format." << std::endl;
				return;
			}
			
			NSOpenGLContext* sharedContext = shared != NULL ? shared->myContext : nil;
			myContext = [[NSOpenGLContext alloc] initWithFormat:pixFmt
												   shareContext:sharedContext];
			[myView setOpenGLContext:myContext];
			if ([myView window] != nil) {
				[myContext setView:myView];
				[myContext update];
			}

			[pixFmt release];
			
			// Update the creation settings from the chosen format
			NSOpenGLPixelFormat* pf = [myView pixelFormat];
			GLint vs = [[myView openGLContext] currentVirtualScreen];
			
			GLint depth;
			[pf getValues:&depth
			 forAttribute:NSOpenGLPFADepthSize forVirtualScreen:vs];
			mySettings.DepthBits = depth;
			
			GLint stencil;
			[pf getValues:&stencil 
			 forAttribute:NSOpenGLPFAStencilSize forVirtualScreen:vs];
			mySettings.StencilBits = stencil;
			
			GLint aa;
			[pf getValues:&aa 
			 forAttribute:NSOpenGLPFAMultisample forVirtualScreen:vs];
			if (aa) {
				GLint aalevel;
				[pf getValues:&aalevel
				 forAttribute:NSOpenGLPFASamples forVirtualScreen:vs];
				mySettings.AntialiasingLevel = aalevel;
			} else {
				mySettings.AntialiasingLevel = 0;
			}
			
			// Get OGL version.
			NSOpenGLContext* current = [NSOpenGLContext currentContext];
			[[myView openGLContext] makeCurrentContext];
			
			GLubyte const * version = glGetString(GL_VERSION);
			if (version == 0) { // This should not happen as myContext is valid.
				sf::Err() << "Error. Unable to retrives OpenGL version." << std::endl;
			} else {
				mySettings.MajorVersion = *version - '0';
				mySettings.MinorVersion = *(version+2) - '0';
			}
			
			[current makeCurrentContext];
		}
	} // namespace priv
} // namespace sf
