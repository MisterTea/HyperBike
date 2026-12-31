

#import <SFML/Window/OSX/SFWindowWrapper.h>
#include <SFML/Window/WindowStyle.hpp>

@interface SFWindowWrapper (Event)

// Closed => NSWindowWillCloseNotification,
// Resized => NSWindowDidResizeNotification,
// LostFocus => NSWindowDidResignKeyNotification,
// GainedFocus => NSWindowDidBecomeKeyNotification.

// Window's events (delegate) :
-(BOOL)windowShouldClose:(id)sender;
-(void)windowDidResize:(NSNotification*)notification;
-(void)windowDidBecomeKey:(NSNotification*)notification;
-(void)windowDidResignKey:(NSNotification*)notification;

@end


@implementation SFWindowWrapper

-(id)initWithWindow:(NSWindow*)window 
	   sfwindowImpl:(sf::priv::WindowImplCocoa*)windowImpl {
	if (self = [super init]) {
		
		myWindow = [window retain];
		myWindowImpl = windowImpl;
		
		[myWindow setAcceptsMouseMovedEvents:YES];
		[myWindow setIgnoresMouseEvents:NO];
		[myWindow setAutodisplay:YES];
		[myWindow setReleasedWhenClosed:NO];
		[myWindow setDelegate:self];
	}
	
	return self;
}

-(void)dealloc {	
	[self close];
	
	[myWindow release];
	[super dealloc];
}

-(CGDirectDisplayID)screenNumber {
	return (CGDirectDisplayID)[[[[myWindow screen] deviceDescription] valueForKey:@"NSScreenNumber"] intValue];
}

-(void)setPositionWithScreenCoord:(NSPoint)point {
	point.y = [[myWindow screen] visibleFrame].size.height - point.y;
	[myWindow setFrameTopLeftPoint:point];
}

-(void)setSize:(NSSize)newSize {
	NSRect frame = [myWindow frame];
	[myWindow setFrame:NSMakeRect(frame.origin.x, frame.origin.y, newSize.width, newSize.height)
			   display:YES];
}

-(float)height {
	return [myWindow frame].size.height;
}

-(float)screenHeight {
	return [[myWindow screen] frame].size.height;
}

-(NSPoint)convertBaseToScreenWithX:(unsigned int)x Y:(unsigned int)y {
	return [myWindow convertBaseToScreen:NSMakePoint(x, y)];
}

-(void)setTitle:(NSString*)newTitle {
	[myWindow setTitle:newTitle];
}

-(void)hide {
	[myWindow orderOut:nil];
}

-(void)unhide {
	[myWindow makeKeyAndOrderFront:nil];
}

-(void)close {
	[myWindow close];
}

-(BOOL)windowShouldClose:(id)sender {
	myWindowImpl->WindowClosed();
	return NO;
}

-(void)windowDidResize:(NSNotification*)notification {
	NSSize newSize = [[myWindow contentView]frame].size;
	myWindowImpl->WindowResized(newSize.width, newSize.height);
}

-(void)windowDidBecomeKey:(NSNotification*)notification {
	myWindowImpl->WindowGainedFocus();
}

-(void)windowDidResignKey:(NSNotification*)notification {
	myWindowImpl->WindowLostFocus();
}

@end

