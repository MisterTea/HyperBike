

#import <SFML/Window/OSX/SFOpenGLView.h>
#include <iostream>

/* DISCUSSION ABOUT EVENT HANDLING :
 ==================================
 
 Local monitoring events is not a good solution as it still required some action for window event such close or minimize. Moreover, it would require a special (singletoned) class to manage all view and for each event it must determine which view owns the event.
 
 file:///Developer/Documentation/DocSets/com.apple.adc.documentation.AppleSnowLeopard.CoreReference.docset/Contents/Resources/Documents/documentation/Cocoa/Conceptual/EventOverview/MonitoringEvents/MonitoringEvents.html
 */

@interface SFOpenGLView (Private)

-(void)mouseDown:(NSEvent*)theEvent;
-(void)mouseUp:(NSEvent*)theEvent;

-(void)mouseMoved:(NSEvent*)theEvent;

-(void)rightMouseDown:(NSEvent*)theEvent;
-(void)rightMouseUp:(NSEvent*)theEvent;

-(void)otherMouseDown:(NSEvent*)theEvent;
-(void)otherMouseUp:(NSEvent*)theEvent;

-(void)scrollWheel:(NSEvent*)theEvent;

-(void)mouseEntered:(NSEvent*)theEvent;
-(void)mouseExited:(NSEvent*)theEvent;

-(void)keyDown:(NSEvent*)theEvent;
-(void)keyUp:(NSEvent*)theEvent;
-(void)flagsChanged:(NSEvent*)theEvent;

@end

@implementation SFOpenGLView

-(id)initWithFrame:(NSRect)frameRect 
	  sfwindowImpl:(sf::priv::WindowImplCocoa*)windowImpl {
	
	/*
	 ////////////////////////////////////////////////////////////
	 /// Return whether the mouse is on our window
	 ////////////////////////////////////////////////////////////
	 - (BOOL)mouseInside
	 {
	 NSAssert([self window] != nil, @"expected valid window");
	 NSAssert([self view] != nil, @"expected valid OpenGL view");
	 
	 BOOL flag = NO;
	 
	 if ([[self window] isVisible]) {
	 NSPoint relativeToWindow = [[self window] mouseLocationOutsideOfEventStream];
	 NSPoint relativeToView = [[self view] convertPoint:relativeToWindow fromView:nil];
	 
	 if (NSPointInRect (relativeToView, [[self view] bounds]))
	 {
	 flag = YES;
	 }
	 }
	 
	 return flag;
	 }
	 */
#warning Fix Me
	// change NO value to YES if mouse is inside the view.
	
	if (self = [super initWithFrame:frameRect]) {
		[self setWantsBestResolutionOpenGLSurface:NO];
		myWindowImpl = windowImpl;
		trackingTag = [self addTrackingRect:[self frame] owner:self userData:nil assumeInside:NO];
	}
	
	return self;
}

-(float)height {
	return [self frame].size.height;
}

-(BOOL)acceptsFirstResponder { // Accepts key event.
    return YES;
}

-(BOOL)canBecomeKeyView { // Accepts key event.
	return YES;
}

-(void)mouseDown:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	float h = [self bounds].size.height;
	myWindowImpl->MouseDownAt(sf::Mouse::Left, loc.x, h - loc.y);
}

-(void)mouseUp:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	float h = [self bounds].size.height;
	myWindowImpl->MouseUpAt(sf::Mouse::Left, loc.x, h - loc.y);
}

-(void)mouseMoved:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	// Don't forget to change to SFML coord system.
	float h = [self bounds].size.height;
	myWindowImpl->MouseMovedAt(loc.x, h - loc.y);
}

-(void)rightMouseDown:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	// Don't forget to change to SFML coord system.
	float h = [[theEvent window] frame].size.height;
	myWindowImpl->MouseDownAt(sf::Mouse::Right, loc.x, h - loc.y);
}

-(void)rightMouseUp:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	// Don't forget to change to SFML coord system.
	float h = [[theEvent window] frame].size.height;
	myWindowImpl->MouseUpAt(sf::Mouse::Right, loc.x, h - loc.y);
}

-(void)otherMouseDown:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	sf::Mouse::Button button;
	switch ([theEvent buttonNumber]) {
		case 2:
			button = sf::Mouse::Middle;
			break;
		case 3:
			button = sf::Mouse::XButton1;
			break;
		case 4:
			button = sf::Mouse::XButton2;
			break;
		default:
			break;
	}
	// Don't forget to change to SFML coord system.
	float h = [[theEvent window] frame].size.height;
	myWindowImpl->MouseDownAt(button, loc.x, h - loc.y);
}

-(void)otherMouseUp:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	sf::Mouse::Button button;
	switch ([theEvent buttonNumber]) {
		case 2:
			button = sf::Mouse::Middle;
			break;
		case 3:
			button = sf::Mouse::XButton1;
			break;
		case 4:
			button = sf::Mouse::XButton2;
			break;
		default:
			break;
	}
	// Don't forget to change to SFML coord system.
	float h = [[theEvent window] frame].size.height;
	myWindowImpl->MouseUpAt(button, loc.x, h - loc.y);
}

-(void)scrollWheel:(NSEvent*)theEvent {
	NSPoint loc = [self convertPoint:[theEvent locationInWindow] fromView:nil];
	// Don't forget to change to SFML coord system.
	float h = [[theEvent window] frame].size.height;
	myWindowImpl->MouseWheelScrolledAt([theEvent deltaY], loc.x, h - loc.y);
}

-(void)mouseEntered:(NSEvent*)theEvent {
	myWindowImpl->MouseMovedIn();
}

-(void)mouseExited:(NSEvent*)theEvent {
	myWindowImpl->MouseMovedOut();
}

-(void)keyDown:(NSEvent*)theEvent {
	myWindowImpl->KeyDown([theEvent keyCode], [theEvent modifierFlags], [theEvent isARepeat]);
	
	if ([[theEvent characters] length] > 0) {
		myWindowImpl->TextEntred([[theEvent characters] characterAtIndex:0], [theEvent isARepeat]);
	}
}

-(void)keyUp:(NSEvent*)theEvent {
	myWindowImpl->KeyUp([theEvent keyCode], [theEvent modifierFlags]);
}

-(void)flagsChanged:(NSEvent*)theEvent {
	// We have to find out if it's a down or up event.
#warning Currently there is no (known) way to determine the status of a modifier key (left/right).
	// One way may be using HID module. =>
	// usagePage = kHIDPage_GenericDesktop, usage = kHIDUsage_GD_Keyboard
	/*
	 * This results in the following : (example)
	 * left shift is pressed => a KeyPressed event is sent (OK)
	 * right shift is pressed => idem (OK)
	 * left shift or right shift is released => a KeyReleased event is sent (WRONG)
	 * last shift key is released => a KeyReleased event is sent (OK)
	 */
	bool new_state_alt = [theEvent modifierFlags] & NSAlternateKeyMask;
	bool new_state_ctrl = [theEvent modifierFlags] & NSControlKeyMask;
	bool new_state_shift = [theEvent modifierFlags] & NSShiftKeyMask;
	bool new_state_cmd = [theEvent modifierFlags] & NSCommandKeyMask;
	
	switch (sf::priv::WindowImplCocoa::NSKeyCodeToSFMLKeyCode([theEvent keyCode])) {
		case sf::Key::RAlt:
		case sf::Key::LAlt:
			if (new_state_alt) { // The alt key is now on.
				myWindowImpl->KeyDown([theEvent keyCode], [theEvent modifierFlags], false);
			} else { // The alt key is now off.
				myWindowImpl->KeyUp([theEvent keyCode], [theEvent modifierFlags]);
			}
			break;
			
		case sf::Key::RControl:
		case sf::Key::LControl:
			if (new_state_ctrl) { // The alt key is now on.
				myWindowImpl->KeyDown([theEvent keyCode], [theEvent modifierFlags], false);
			} else { // The alt key is now off.
				myWindowImpl->KeyUp([theEvent keyCode], [theEvent modifierFlags]);
			}
			break;
			
		case sf::Key::RShift:
		case sf::Key::LShift:
			if (new_state_shift) { // The alt key is now on.
				myWindowImpl->KeyDown([theEvent keyCode], [theEvent modifierFlags], false);
			} else { // The alt key is now off.
				myWindowImpl->KeyUp([theEvent keyCode], [theEvent modifierFlags]);
			}
			break;
			
		case sf::Key::RSystem:
		case sf::Key::LSystem:
			if (new_state_cmd) { // The alt key is now on.
				myWindowImpl->KeyDown([theEvent keyCode], [theEvent modifierFlags], false);
			} else { // The alt key is now off.
				myWindowImpl->KeyUp([theEvent keyCode], [theEvent modifierFlags]);
			}
			break;
			
	default:
		break;
	}
}

@end
