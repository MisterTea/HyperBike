#include <SFML/Window/OSX/WindowImplCocoa.hpp>
#import <SFML/Window/OSX/SFOpenGLView.h>
#import <SFML/Window/OSX/SFWindowWrapper.h>
#import <Foundation/NSAutoreleasePool.h>
#include <SFML/System/Err.hpp>
#include <SFML/Window/WindowStyle.hpp>
#include <SFML/System/Utf.hpp>
#include <iterator>
#include <cmath>

namespace sf { 
	namespace priv {		
		WindowImplCocoa::WindowImplCocoa(WindowHandle handle) :
		myOurWindow(false),
		myUseKeyRepeat(false),
		myMouseIn(false),
		myWheelStatus(0.f) {
			[NSApplication sharedApplication];
			myPool = [[NSAutoreleasePool alloc] init];
			
			SetUpProcessAsApplication();
			
			// 'handle' can be either a NSWindow or a NSView.
			myHandle = [(id)handle retain];
			if ([myHandle isKindOfClass:[NSWindow class]]) {
				// Setup window event.
				myWindow = [[SFWindowWrapper alloc] initWithWindow:myHandle 
													  sfwindowImpl:this];
				
				// Setup in-view event.
				myOGLView = [[SFOpenGLView alloc] initWithFrame:[[myHandle contentView] frame]
												   sfwindowImpl:this];
				if (myOGLView == nil) {
					Err() << "Error. Unable to create a valid OGL view." << std::endl;
					return;
				}
				
				// Add the ogl view to the given window.
				[myHandle setContentView:myOGLView];
				
			} else if ([myHandle isKindOfClass:[NSView class]]) {
				// Setup window event.
				myWindow = [[SFWindowWrapper alloc] initWithWindow:[myHandle window] 
													  sfwindowImpl:this];
				
				// Setup in-view event.
				myOGLView = [[SFOpenGLView alloc] initWithFrame:[myHandle frame]
												   sfwindowImpl:this];
				if (myOGLView == nil) {
					Err() << "Error. Unable to create a valid OGL view." << std::endl;
					return;
				}
				
				// Add the ogl view to the given view.
				[myHandle addSubview:myOGLView];
				
			} else {
				Err() 
				<< "Cannot import this Window Handle because it is neither "
				<< "a <NSWindow*> nor <NSView*> object "
				<< "(or any of their subclasses). You gave a <" 
				<< [[myHandle className] UTF8String]
				<< "> object."
				<< std::endl;
				return;
			}
		}
		
		WindowImplCocoa::WindowImplCocoa(VideoMode mode, const std::string& title, 
										 unsigned long style) :
		myOurWindow(true),
		myUseKeyRepeat(false),
		myMouseIn(false),
		myWheelStatus(0.f) {
			[NSApplication sharedApplication];
			myPool = [[NSAutoreleasePool alloc] init];
			
			SetUpProcessAsApplication();
			
			// We create our own window with the given parameters.
			myWidth = mode.Width;
			myHeight = mode.Height;
			NSRect rect = NSMakeRect(0, 0, mode.Width, mode.Height);
			
			unsigned int nsStyle = NSBorderlessWindowMask;
			if (!(style & Style::Fullscreen)) { // if fullscrean we keep our NSBorderlessWindowMask.
				if (style & Style::Titlebar) nsStyle |= NSTitledWindowMask | NSMiniaturizableWindowMask;
				if (style & Style::Resize)   nsStyle |= NSResizableWindowMask;
				if (style & Style::Close)    nsStyle |= NSClosableWindowMask;
			}
			
			myHandle = [[NSWindow alloc] initWithContentRect:rect 
												   styleMask:nsStyle 
													 backing:NSBackingStoreBuffered 
													   defer:NO];
			
			if (style & Style::Fullscreen) {
				// We place the window above everything else.
				[myHandle setLevel:NSMainMenuWindowLevel+1];
				[myHandle setOpaque:YES];
				[myHandle setHidesOnDeactivate:YES];
				/* Note to future version : starting with OS 10.5 NSView provides
				 * a new method -enterFullScreenMode:withOptions: which could be a
				 * good alternative.
				 */
			} else {
				// Only to be cool :
				[myHandle center];
			}
			
			// Setup window event.
			myWindow = [[SFWindowWrapper alloc] initWithWindow:myHandle 
												  sfwindowImpl:this];
			
			// Setup in-view event.
			myOGLView = [[SFOpenGLView alloc] initWithFrame:[[myHandle contentView] frame]
											   sfwindowImpl:this];
			
			// Add the ogl view to our window.
			[myHandle setContentView:myOGLView];
			
			// Set title.
			SetTitle(title);
		}
		
		WindowImplCocoa::~WindowImplCocoa() {
			[myWindow close];
			
			[myWindow release];
			[myOGLView release];
			[myHandle release];
			[myPool release];
		}
		
		NSOpenGLViewRef WindowImplCocoa::GetOGLView() const {
			return myOGLView;
		}
		
		void WindowImplCocoa::WindowClosed(void) {			
			Event event;
			event.Type = Event::Closed;
			
            PushEvent(event);
		}
		
		void WindowImplCocoa::WindowResized(unsigned int width, unsigned int height) {
			myWidth  = width;
			myHeight = height;
			
			[myOGLView update];
			
			Event event;
			event.Type = Event::Resized;
			event.Size.Width  = myWidth;
			event.Size.Height = myHeight;
			
            PushEvent(event);
		}
		
		void WindowImplCocoa::WindowLostFocus(void) {
			Event event;
			event.Type = Event::LostFocus;
			
            PushEvent(event);
		}
		
		void WindowImplCocoa::WindowGainedFocus(void) {
			Event event;
			event.Type = Event::GainedFocus;
			
            PushEvent(event);
		}
		
		void WindowImplCocoa::MouseDownAt(Mouse::Button button, int x, int y) {
			{
				Event event;
				event.Type = Event::MouseButtonPressed;
				event.MouseButton.Button = button;
				event.MouseButton.X = x;
				event.MouseButton.Y = y;
				
				PushEvent(event);
			}
		}
		
		void WindowImplCocoa::MouseUpAt(Mouse::Button button, int x, int y) {
			{
				Event event;
				event.Type = Event::MouseButtonReleased;
				event.MouseButton.Button = button;
				event.MouseButton.X = x;
				event.MouseButton.Y = y;
				
				PushEvent(event);
			}
		}
		
		void WindowImplCocoa::MouseMovedAt(int x, int y) {
			if (myMouseIn) {
				Event event;
				event.Type = Event::MouseMoved;
				event.MouseMove.X = x;
				event.MouseMove.Y = y;
				
				PushEvent(event);
			}
		}
		
		void WindowImplCocoa::MouseWheelScrolledAt(float delta, int x, int y) {
			myWheelStatus += delta;
			if (std::fabs(myWheelStatus) > 1.0f) {
				Event event;
				event.Type = Event::MouseWheelMoved;
				event.MouseWheel.Delta = (int) myWheelStatus;
				event.MouseWheel.X = x;
				event.MouseWheel.Y = y;
				
				PushEvent(event);
				
				// Remove as much integer units as the one that have been put in the event
				myWheelStatus -= (int) myWheelStatus;
			}
		}
		
		void WindowImplCocoa::MouseMovedIn(void) {
			Event event;
			event.Type = Event::MouseEntered;
			myMouseIn = true;
			
			PushEvent(event);
		}
		void WindowImplCocoa::MouseMovedOut(void) {
			Event event;
			event.Type = Event::MouseLeft;
			myMouseIn = false;
			
			PushEvent(event);
		}
		
		void WindowImplCocoa::KeyDown(unsigned short keycode, unsigned int modifierFlags, bool isARepeat) {
			if (myUseKeyRepeat || !isARepeat) {
				Event event;
				event.Type = Event::KeyPressed;
				
				event.Key.Code = NSKeyCodeToSFMLKeyCode(keycode);
				if (event.Key.Code == Key::Count) {
					NSLog(@"Unknown key (pressed)");
					return; // Not a valid/supported key.
				}
				
				event.Key.Alt = modifierFlags & NSAlternateKeyMask;
				event.Key.Control = modifierFlags & NSControlKeyMask;
				event.Key.Shift = modifierFlags & NSShiftKeyMask;
				
				PushEvent(event);
			}
		}
		
		void WindowImplCocoa::KeyUp(unsigned short keycode, unsigned int modifierFlags) {
			Event event;
			event.Type = Event::KeyReleased;
			
			event.Key.Code = NSKeyCodeToSFMLKeyCode(keycode);
			if (event.Key.Code == Key::Count) {
				NSLog(@"Unknown key (released)");
				return; // Not a valid/supported key.
			}
			
			event.Key.Alt = modifierFlags & NSAlternateKeyMask;
			event.Key.Control = modifierFlags & NSControlKeyMask;
			event.Key.Shift = modifierFlags & NSShiftKeyMask;
			
			PushEvent(event);
		}
		
		void WindowImplCocoa::TextEntred(Uint32 charcode, bool isARepeat) {
			if (myUseKeyRepeat || !isARepeat) {
				Event event;
				event.Type = Event::TextEntered;
				event.Text.Unicode = charcode;
				
				PushEvent(event);
			}
		}
		
		Key::Code WindowImplCocoa::NSKeyCodeToSFMLKeyCode(unsigned short keycode) {
			/* Based on http://forums.macrumors.com/showthread.php?t=780577 */
			switch (keycode) {
				case 0x00: 			return Key::A;
				case 0x0b:			return Key::B;
				case 0x08:			return Key::C;
				case 0x02:			return Key::D;
				case 0x0e:			return Key::E;
				case 0x03:			return Key::F;
				case 0x05:			return Key::G;
				case 0x04:			return Key::H;
				case 0x22:			return Key::I;
				case 0x26:			return Key::J;
				case 0x28:			return Key::K;
				case 0x25:			return Key::L;
				case 0x2e:			return Key::M;
				case 0x2d:			return Key::N;
				case 0x1f:			return Key::O;
				case 0x23:			return Key::P;
				case 0x0c:			return Key::Q;
				case 0x0f:			return Key::R;
				case 0x01:			return Key::S;
				case 0x11:			return Key::T;
				case 0x20:			return Key::U;
				case 0x09:			return Key::V;
				case 0x0d:			return Key::W;
				case 0x07:			return Key::X;
				case 0x10:			return Key::Y;
				case 0x06:			return Key::Z;
				case 0x1d:			return Key::Num0;
				case 0x12:			return Key::Num1;
				case 0x13:			return Key::Num2;
				case 0x14:			return Key::Num3;
				case 0x15:			return Key::Num4;
				case 0x17:			return Key::Num5;
				case 0x16:			return Key::Num6;
				case 0x1a:			return Key::Num7;
				case 0x1c:			return Key::Num8;
				case 0x19:			return Key::Num9;
				case 0x35:			return Key::Escape;
				case 0x3b:			return Key::LControl;
				case 0x38:			return Key::LShift;
				case 0x3a:			return Key::LAlt;
				case 0x37:			return Key::LSystem;
				case 0x3e:			return Key::RControl;
				case 0x3c:			return Key::RShift;
				case 0x3d:			return Key::RAlt;
				case 0x36:			return Key::RSystem;
#warning unknown key code for Menu
		//		case 0x:			return Key::Menu;
				case 0x21:			return Key::LBracket;
				case 0x1e:			return Key::RBracket;
				case 0x29:			return Key::SemiColon;
				case 0x2b:			return Key::Comma;
				case 0x2f:			return Key::Period;
				case 0x27:			return Key::Quote;
				case 0x2c:			return Key::Slash;
				case 0x2a:			return Key::BackSlash;
#warning 0x0a is for "Non-US Backslash" (from HID Calibrator, a sample provided by Apple).
				case 0x0a:			return Key::Tilde;
				case 0x18:			return Key::Equal;
				case 0x32:			return Key::Dash;
				case 0x31:			return Key::Space;
				case 0x24:			return Key::Return;
#warning unknown key code for Back
		//		case 0x:			return Key::Back;
				case 0x30:			return Key::Tab;
				case 0x74:			return Key::PageUp;
				case 0x79:			return Key::PageDown;
				case 0x77:			return Key::End;
				case 0x73:			return Key::Home;
#warning unknown key code for Insert
		//		case 0x:			return Key::Insert;
				case 0x33:			return Key::Delete;
				case 0x45:			return Key::Add;
				case 0x4e:			return Key::Subtract;
				case 0x43:			return Key::Multiply;
				case 0x4b:			return Key::Divide;
				case 0x7b:			return Key::Left;
				case 0x7c:			return Key::Right;
				case 0x7e:			return Key::Up;
				case 0x7d:			return Key::Down;
				case 0x52:			return Key::Numpad0;
				case 0x53:			return Key::Numpad1;
				case 0x54:			return Key::Numpad2;
				case 0x55:			return Key::Numpad3;
				case 0x56:			return Key::Numpad4;
				case 0x57:			return Key::Numpad5;
				case 0x58:			return Key::Numpad6;
				case 0x59:			return Key::Numpad7;
				case 0x5b:			return Key::Numpad8;
				case 0x5c:			return Key::Numpad9;
				case 0x7a:			return Key::F1;
				case 0x78:			return Key::F2;
				case 0x63:			return Key::F3;
				case 0x76:			return Key::F4;
				case 0x60:			return Key::F5;
				case 0x61:			return Key::F6;
				case 0x62:			return Key::F7;
				case 0x64:			return Key::F8;
				case 0x65:			return Key::F9;
				case 0x6d:			return Key::F10;
				case 0x67:			return Key::F11;
				case 0x6f:			return Key::F12;
				case 0x69:			return Key::F13;
				case 0x6b:			return Key::F14;
				case 0x71:			return Key::F15;
#warning unknown key code for PAUSE
		//		case 0x:			return Key::PAUSE;
				default:			return Key::Count; // An unknown key.
			}
		}
		
		WindowHandle WindowImplCocoa::GetHandle() const {
			return myHandle;
		}
		
		void WindowImplCocoa::ProcessEvents(bool block) {
#warning ProcessEvents : no blocking mode implemented yet.
			if (block) {
				Err() << "Blocking mode is not yet implemented on Mac OS X" << std::endl;
			}
			
			[[NSApplication sharedApplication] processEvent];
			/* Note : 
			 * «warning: 'NSApplication' may not respond to '-processEvent'»
			 * is note to be taken in consideration : look at SFApplication.m
			 * We have dynamically defined a new method for NSApplication.
			 */
		}
		
		void WindowImplCocoa::ShowMouseCursor(bool show) {
			if (show) {
				[NSCursor unhide];
			} else {
				[NSCursor hide];
			}
		}
		
		void WindowImplCocoa::SetCursorPosition(unsigned int x, unsigned int y) {
			// Flip for SFML window coordinate system
			y = [myWindow height] - y;
			
			// Adjust for view reference instead of window
			y -= [myWindow height] - [myOGLView height];
			
			// Convert to screen coordinates
			NSPoint scrCoord = [myWindow convertBaseToScreenWithX:x Y:y];
			
			// Flip screen coodinates
			scrCoord.y = [myWindow screenHeight] - scrCoord.y;
			
			CGDisplayMoveCursorToPoint([myWindow screenNumber], CGPointMake(scrCoord.x, scrCoord.y));
		}
		
		void WindowImplCocoa::SetPosition(int x, int y) {
			[myWindow setPositionWithScreenCoord:NSMakePoint(x, y)];
		}
		
		void WindowImplCocoa::SetSize(unsigned int width, unsigned int height) {
			// Resize the window if we own it.
			if (myOurWindow) {
				[myWindow setSize:NSMakeSize(width, height)];
				myWidth = width;
				myHeight = height;
			} else {
				// Resize the view.
				NSRect frame = [myOGLView frame];
				[myOGLView setFrame:NSMakeRect(frame.origin.x, frame.origin.y, width, height)];
			}
			
			[myOGLView update];
		}
		
		void WindowImplCocoa::SetTitle(const std::string& title) {
			// NSString* str = [NSString stringWithCString:title.c_str() length:title.size()]; 
			// is Deprecated in 10.4
			
			std::string utf8; utf8.reserve(title.size() + 1);
			Utf8::FromAnsi(title.begin(), title.end(), std::back_inserter(utf8));
			NSString* str = [NSString stringWithCString:title.c_str() encoding:NSUTF8StringEncoding];
			
			[myWindow setTitle:str];
		}
		
		void WindowImplCocoa::Show(bool show) {
			if (show) {
				[myWindow unhide];
			} else {
				[myWindow hide];
			}
		}
		
		void WindowImplCocoa::EnableKeyRepeat(bool enabled) {
			myUseKeyRepeat = enabled;
		}
		
		void WindowImplCocoa::SetIcon(unsigned int width, unsigned int height, const Uint8* pixels) {
#warning WindowImplCocoa::SetIcon not yet implemented.
			Err() << "SetIcon is not yet avalaible on Mac OS X" << std::endl;
			
			/*
			 file:///Developer/Documentation/DocSets/com.apple.adc.documentation.AppleSnowLeopard.CoreReference.docset/Contents/Resources/Documents/documentation/Cocoa/Reference/ApplicationKit/Classes/NSBitmapImageRep_Class/Reference/Reference.html#//apple_ref/occ/instm/NSBitmapImageRep/initWithBitmapDataPlanes:pixelsWide:pixelsHigh:bitsPerSample:samplesPerPixel:hasAlpha:isPlanar:colorSpaceName:bitmapFormat:bytesPerRow:bitsPerPixel:
			 
			 http://stackoverflow.com/questions/2496113/creating-nsimage-from-nsbitmaprep-from-int-using-nsdata
			 */
//			NSImage* icon = [[NSImage alloc] initWith???];
//			
//			[[NSApplication sharedApplication] setApplicationIconImage:icon];
//
//			[icon release];
		}
		
		void WindowImplCocoa::SetUpProcessAsApplication(void) {
			static bool isTheProcessSetAsApplication = false; // Only once
			if (!isTheProcessSetAsApplication) {
				// Set the process as a normal application so it can get focus.
				ProcessSerialNumber psn;
				
				if (!GetCurrentProcess(&psn)) {
					TransformProcessType(&psn, kProcessTransformToForegroundApplication);
					SetFrontProcess(&psn);
				}
				
				[[NSApplication sharedApplication] finishLaunching];
			}
		}
	}
}
